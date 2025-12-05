import { notifyError } from '../utils/notify'
import { useEffect, useState } from 'react'
import { useAuth } from '../store/auth'
import {
  fetchConversations,
  createConversation,
  fetchConversationMessages,
  sendConversationMessage,
} from '../services/conversations'
import { fetchCandidates, fetchCandidate } from '../services/candidates'
import { fetchSubscriptions } from '../services/subscriptions'
import { Link, useSearchParams, useNavigate } from 'react-router-dom'

/**
 * Messages
 *
 * Unified messaging interface allowing any two participants (candidate or recruiter)
 * to chat in a single conversation. Conversations are identified by a Conversation
 * document which stores the participant emails and roles. This component fetches
 * conversations for the logged-in user, allows creating or selecting a conversation
 * based on URL query parameters, loads messages for the selected conversation and
 * allows sending new messages. Candidate-specific rules (cannot send two messages
 * in a row) are enforced on the client.
 */
export default function Messages() {
  const { user, role } = useAuth()
  const navigate = useNavigate()
  // List of all conversations for the logged in user
  const [conversations, setConversations] = useState([])
  // Currently selected conversation document
  const [selectedConversation, setSelectedConversation] = useState(null)
  // Messages within the selected conversation
  const [messages, setMessages] = useState([])
  // Text input state
  const [inputText, setInputText] = useState('')
  // Loading state for conversations
  const [loading, setLoading] = useState(true)
  // Derived profile of the other participant in the selected conversation
  const [counterpartProfile, setCounterpartProfile] = useState(null)
  // Candidate's own candidateId (for logged in candidate) to allow conversation lookup when email alone is insufficient
  const [myCandidateId, setMyCandidateId] = useState(null)
  const [isSubscribed, setIsSubscribed] = useState(false)
  const [subCheckDone, setSubCheckDone] = useState(false)
  // URL query params used to auto-create/select a conversation
  const [searchParams] = useSearchParams()


  // Check subscription status for candidates so we can allow them to start
  // recruiter-candidate conversations only when subscribed.
  useEffect(() => {
    let cancelled = false;

    const checkSub = async () => {
      if (role !== 'candidate' || !user || !user.email) {
        if (!cancelled) {
          setIsSubscribed(false);
          setSubCheckDone(true);
        }
        return;
      }
      try {
        const data = await fetchSubscriptions({ email: user.email });
        const subs = Array.isArray(data?.subscriptions)
          ? data.subscriptions
          : Array.isArray(data)
          ? data
          : [];
        const active = subs.some((s) => s?.active !== false);
        if (!cancelled) {
          setIsSubscribed(active);
          setSubCheckDone(true);
        }
      } catch (err) {
        console.error('Failed to check subscription status', err);
        if (!cancelled) {
          setIsSubscribed(false);
          setSubCheckDone(true);
        }
      }
    };

    checkSub();
    return () => {
      cancelled = true;
    };
  }, [user, role]);
  // Resolve candidateId for logged in candidates
  useEffect(() => {
    const resolveCandidateId = async () => {
      if (role === 'candidate' && user && user.email && !myCandidateId) {
        try {
          const list = await fetchCandidates({ q: user.email })
          const arr = Array.isArray(list) ? list : []
          const me = arr.find(
            (c) => (c.email || '').toLowerCase() === String(user.email).toLowerCase(),
          )
          if (me) setMyCandidateId(me.id || me._id || me.candidateId)
        } catch (err) {
          console.warn('Failed to resolve candidate id for current user', err)
        }
      }
    }
    resolveCandidateId()
  }, [user, role, myCandidateId])

  // Load all conversations for the logged in user (triggered when user or myCandidateId changes)
  useEffect(() => {
    const loadConversations = async () => {
      if (!user || !user.email) {
        setConversations([])
        setLoading(false)
        return
      }
      setLoading(true)
      try {
        const convs = await fetchConversations(user.email, role === 'candidate' ? myCandidateId : undefined)
        setConversations(Array.isArray(convs) ? convs : [])
      } catch (err) {
        console.error('Failed to load conversations', err)
        setConversations([])
      } finally {
        setLoading(false)
      }
    }
    loadConversations()
  }, [user, role, myCandidateId])

  // Auto-select or create a conversation based on URL query params
  useEffect(() => {
    const initFromParams = async () => {
      if (!user || !user.email || loading) return
      const candidateId = searchParams.get('candidateId')
      const recruiterEmailParam = searchParams.get('recruiterEmail')
      const candidateEmailParam = searchParams.get('candidateEmail')

      // Determine if query defines a target conversation
      if (!candidateId && !recruiterEmailParam && !candidateEmailParam) {
        // No query; auto-select first conversation if any
        if (!selectedConversation && conversations.length > 0) {
          setSelectedConversation(conversations[0])
        }
        return
      }
      // Determine other participant info
      let otherEmail = null
      let otherRole = null
      let otherCandidateId = null
      if (recruiterEmailParam) {
        otherEmail = recruiterEmailParam.trim().toLowerCase()
        otherRole = 'recruiter'
      } else if (candidateEmailParam) {
        otherEmail = candidateEmailParam.trim().toLowerCase()
        otherRole = 'candidate'
      }
      if (candidateId) {
        otherCandidateId = candidateId
        otherRole = 'candidate'
        // If we don't have candidate email yet (for recruiter or candidate),
        // attempt to fetch candidate details so that both sides can see the
        // conversation by email as well as candidateId.
        if (!otherEmail) {
          try {
            const cand = await fetchCandidate(candidateId)
            if (cand && cand.email) {
              otherEmail = String(cand.email).trim().toLowerCase()
            }
          } catch (err) {
            // silently ignore; candidate may not exist yet
          }
        }
      }
      // Build a participants array for conversation creation
      // Always include the logged in user as first participant
      if (!otherEmail && !otherCandidateId) {
        return
      }
      const parts = []
      // Add current user
      parts.push({ email: String(user.email).trim().toLowerCase(), role })
      // Add other participant; include candidateId if provided
      const other = { role: otherRole }
      if (otherEmail) other.email = otherEmail
      if (otherCandidateId) other.candidateId = String(otherCandidateId)
      parts.push(other)
      // See if such conversation already exists
      let existing = conversations.find((c) => {
        if (!Array.isArray(c.participants)) return false
        const emails = c.participants
          .map((p) => (p.email || '').toLowerCase())
          .filter(Boolean)
        // CandidateId-based match when email missing
        const candidateIds = c.participants
          .map((p) => p.candidateId)
          .filter(Boolean)
        let match = emails.includes(String(user.email).toLowerCase())
        if (otherEmail) match = match && emails.includes(otherEmail)
        if (otherCandidateId) match = match && candidateIds.includes(String(otherCandidateId))
        return match
      })
      try {
        let conv
        if (existing) {
          conv = existing
        } else {
          conv = await createConversation({ participants: parts })
          // Add to local state
          setConversations((prev) => {
            const arr = Array.isArray(prev) ? [...prev] : []
            arr.unshift(conv)
            return arr
          })
        }
        setSelectedConversation(conv)
      } catch (err) {
        console.error('Failed to create or fetch conversation', err)
        // fallback: do nothing
      }
    }
    initFromParams()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conversations, loading, searchParams])

  // When selected conversation changes, load its messages
  useEffect(() => {
    const loadMessages = async () => {
      if (!selectedConversation) {
        setMessages([])
        return
      }
      try {
        const msgs = await fetchConversationMessages(selectedConversation._id)
        setMessages(Array.isArray(msgs) ? msgs : [])
      } catch (err) {
        console.error('Failed to load messages', err)
        setMessages([])
      }
    }
    loadMessages()
  }, [selectedConversation])

  // Derive counterpart profile from selected conversation
  useEffect(() => {
    if (!selectedConversation || !user) {
      setCounterpartProfile(null)
      return
    }
    const others = (selectedConversation.participants || []).filter((p) => {
      const pEmail = (p.email || '').toLowerCase()
      return pEmail && pEmail !== String(user.email).toLowerCase()
    })
    if (others.length > 0) {
      const p = others[0]
      // Build a simple profile; we only know email and maybe candidateId
      const profile = {
        email: p.email || '',
        candidateId: p.candidateId || null,
        role: p.role || null,
      }
      // Use email local part as name fallback
      let name = ''
      if (p.email) {
        name = p.email.split('@')[0]
      } else if (p.candidateId) {
        name = `Candidate ${p.candidateId}`
      }
      profile.name = name
      setCounterpartProfile(profile)
    } else {
      setCounterpartProfile(null)
    }
  }, [selectedConversation, user])

  // Handle sending a new message
  const handleSend = async () => {
    const txt = inputText.trim()
    if (!txt || !selectedConversation) return
    try {
      await sendConversationMessage(selectedConversation._id, {
        text: txt,
        fromRole: role,
        fromEmail: user.email,
      })
      setInputText('')
      // Reload messages after sending
      const msgs = await fetchConversationMessages(selectedConversation._id)
      setMessages(Array.isArray(msgs) ? msgs : [])
      // Update conversations list with last message info
      setConversations((prev) => {
        return prev.map((c) => {
          if (c._id === selectedConversation._id) {
            return { ...c, lastMessage: txt, lastAt: new Date() }
          }
          return c
        })
      })
    } catch (err) {
      console.error('Failed to send message', err)
      const msg = err?.response?.data?.message || 'Could not send message'
      notifyError(msg)
    }
  }

  // Candidate cannot send two messages in a row; recruiter can always send
  const canSend = () => {
    if (!selectedConversation) return false

    // Recruiter can always send messages.
    if (role === 'recruiter') return true

    const participants = Array.isArray(selectedConversation.participants)
      ? selectedConversation.participants
      : []

    const isCandidateCandidateConv =
      participants.length >= 2 &&
      participants.every((p) => (p.role || '').toLowerCase() === 'candidate')

    // When there are no messages yet:
    // - allow candidate to start only in candidate-candidate conversations
    // - allow candidate to start recruiter-candidate conversations *only* if subscribed
    if (!Array.isArray(messages) || messages.length === 0) {
      if (isCandidateCandidateConv) return true

      // recruiter-candidate new conversation: only subscribed candidates can start
      if (!subCheckDone) return false
      return isSubscribed
    }

    // Once there is at least one message in the conversation, candidates
    // are always allowed to reply (both in candidate-candidate and
    // recruiter-candidate flows). This also allows non-subscribed
    // candidates to reply when a recruiter starts the conversation.
    return true
  }

  // Render conditions
  if (!user) {
    return <div className="container py-10">Please log in to view messages.</div>
  }
  if (role !== 'candidate' && role !== 'recruiter') {
    return <div className="container py-10">Messaging is only available for candidates and recruiters.</div>
  }

  return (
    <div className="container py-8 flex flex-col md:flex-row gap-4 h-full">
      {/* Conversation list */}
      <div className="md:w-1/3 w-full border-r pr-4">
        <h1 className="text-xl font-semibold mb-2">Conversations</h1>
        {loading ? (
          <p>Loading…</p>
        ) : conversations.length ? (
          <ul>
            {conversations.map((c) => {
              const isSelected = selectedConversation && c._id === selectedConversation._id
              // Determine label from other participants
              const others = (c.participants || []).filter((p) => {
                const pEmail = (p.email || '').toLowerCase()
                return user && pEmail && pEmail !== String(user.email).toLowerCase()
              })
              const label = others.length
                ? others
                    .map((p) => p.email || p.candidateId || 'Unknown')
                    .join(', ')
                : 'Unknown'
              return (
                <li key={c._id} className="mb-2">
                  <button
                    className={`block w-full text-left p-2 rounded-md ${
                      isSelected
                        ? 'bg-emerald-100'
                        : 'hover:bg-gray-100 dark:hover:bg-gray-800'
                    }`}
                    onClick={() => setSelectedConversation(c)}
                  >
                    <div className="font-medium">{label}</div>
                    <div className="text-xs opacity-70 truncate">
                      {c.lastMessage || ''}
                    </div>
                  </button>
                </li>
              )
            })}
          </ul>
        ) : (
          <p className="text-sm opacity-70">
            {role === 'recruiter'
              ? 'No conversations yet. To start a conversation, visit a candidate\'s profile or shortlist and click “Message”.'
              : 'No conversations yet. Start a conversation from a job or shortlist, or wait for a recruiter to message you.'}
          </p>
        )}
      </div>
      {/* Conversation details */}
      <div className="md:flex-1 w-full flex flex-col h-full">
        {selectedConversation ? (
          <>
            {/* Profile of the other participant */}
            {counterpartProfile && (
              <div className="mb-4 p-3 rounded-md border bg-gray-50 dark:bg-gray-800">
                {role === 'recruiter' ? (
                  // Recruiter chatting with candidate
                  <>
                    <div className="font-bold">
                      {counterpartProfile.name || 'Candidate'}
                    </div>
                    {counterpartProfile.email && (
                      <div className="text-sm">{counterpartProfile.email}</div>
                    )}
                    {counterpartProfile.candidateId && (
                      <div className="text-sm opacity-70">ID: {counterpartProfile.candidateId}</div>
                    )}
                    {counterpartProfile.candidateId && (
                      <div>
                        <Link
                          to={`/candidates/${counterpartProfile.candidateId}`}
                          className="text-xs underline"
                        >
                          View full profile
                        </Link>
                      </div>
                    )}
                  </>
                ) : (
                  // Candidate chatting with recruiter or another candidate
                  <>
                    <div className="font-bold">
                      {counterpartProfile.name || 'Participant'}
                    </div>
                    {counterpartProfile.email && (
                      <div className="text-sm">{counterpartProfile.email}</div>
                    )}
                    {counterpartProfile.candidateId && (
                      <div className="text-sm opacity-70">ID: {counterpartProfile.candidateId}</div>
                    )}
                    {counterpartProfile.role === 'candidate' && counterpartProfile.candidateId && (
                      <div>
                        <Link
                          to={`/candidates/${counterpartProfile.candidateId}`}
                          className="text-xs underline"
                        >
                          View full profile
                        </Link>
                      </div>
                    )}
                  </>
                )}
              </div>
            )}
            <div className="flex-1 overflow-y-auto border-b pb-4">
              {messages.map((m) => {
                // Determine who sent the message using role + email fields.
                // For candidate messages, candidateEmail is the sender.
                // For recruiter messages, recruiterEmail is the sender.
                const senderEmail =
                  m.fromRole === 'candidate'
                    ? (m.candidateEmail || '').toLowerCase()
                    : m.fromRole === 'recruiter'
                    ? (m.recruiterEmail || '').toLowerCase()
                    : ''
                const myEmail = (user?.email || '').toLowerCase()
                const isMine = senderEmail && myEmail
                  ? senderEmail === myEmail
                  : m.fromRole === role

                // Label: "You" for own messages, otherwise show the counterpart name/email or generic label.
                let label = 'You'
                if (!isMine) {
                  if (counterpartProfile?.name) {
                    label = counterpartProfile.name
                  } else if (counterpartProfile?.email) {
                    label = counterpartProfile.email
                  } else if (senderEmail) {
                    label = senderEmail
                  } else if (m.fromRole === 'recruiter') {
                    label = 'Recruiter'
                  } else if (m.fromRole === 'candidate') {
                    label = 'Candidate'
                  } else {
                    label = 'Participant'
                  }
                }

                return (
                  <div key={m._id || m.id} className="mb-3">
                    <div className={`text-sm ${isMine ? 'text-right' : 'text-left'}`}>
                      <span className="font-medium">
                        {label}
                      </span>
                      <span className="text-xs opacity-50 ml-2">
                        {m.createdAt ? new Date(m.createdAt).toLocaleString() : ''}
                      </span>
                    </div>
                    <div
                      className={`inline-block px-3 py-2 rounded-lg ${
                        isMine ? 'bg-emerald-100' : 'bg-gray-200 dark:bg-gray-700'
                      } max-w-sm`}
                    >
                      {m.text}
                    </div>
                  </div>
                )
              })}              {!messages.length && (
                <p className="text-sm opacity-70">
                  No messages yet. Say hello to start the conversation.
                </p>
              )}
            </div>
            <div className="mt-4 flex gap-2 items-center">
              <input
                type="text"
                className="flex-1 border rounded-md px-2 py-1"
                placeholder="Type a message…"
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                disabled={!canSend()}
              />
              <button
                className="btn btn-primary"
                onClick={handleSend}
                disabled={!canSend() || !inputText.trim()}
              >
                Send
              </button>
            </div>
            {role === 'candidate' && !canSend() && (
              <p className="text-xs opacity-70 mt-2">
                You can reply once the recruiter sends you a message.
              </p>
            )}
          </>
        ) : (
          <div className="flex items-center justify-center h-full">
            <p className="opacity-70">Select a conversation to start.</p>
          </div>
        )}
      </div>
    </div>
  )
}