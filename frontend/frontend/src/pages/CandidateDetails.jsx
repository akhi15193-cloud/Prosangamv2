import { notifySuccess, notifyError, notifyInfo } from '../utils/notify';

import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom'
import { fetchCandidate, fetchCandidates } from '../services/candidates';
import ProjectCard from '../components/ProjectCard'
import { useAuth } from '../store/auth';
// Use the newer shortlist API. We no longer import addToShortlist from recruiters.
import { addShortlist } from '../services/shortlist'
import { listNotes, addNote, deleteNote } from '../services/notes';
import { saveProject } from '../services/saved';
import { fetchProjects } from '../services/projects'
import { listConnections, sendConnection, respondConnection } from '../services/connections';

export default function CandidateDetails() {
  const { id } = useParams()
const { user, role } = useAuth()
  const email = user?.email || ''

  // state
  const [c, setC] = useState(null)
  const [projects, setProjects] = useState([])
  const [uploadBusy, setUploadBusy] = useState(false)
  const [adding, setAdding] = useState(false)
  // connection status for candidate viewing another candidate: accepted, pending-sent, pending-received, none
  const [connStatus, setConnStatus] = useState(null)
  const [connId, setConnId] = useState(null)
  async function addMeToShortlist(){
    if(!user?.email) return notifyInfo('Login as recruiter to use shortlist');
    try{ setAdding(true); await addShortlist(user.email, id); notifyInfo('Added to your shortlist'); }
    catch(e){ console.error(e); notifyInfo('Failed to add to shortlist'); }
    finally{ setAdding(false); }
  }
  const [notes, setNotes] = useState([])
  const [noteText, setNoteText] = useState('')

  const API_URL = import.meta.env.VITE_API_URL || ''

  useEffect(() => {
    let alive = true
    fetchCandidate(id)
      .then(async (data) => {
        if (!alive) return
        setC(data)
        // load projects for this candidate
        try {
          const ps = await fetchProjects({ candidateId: data?.id })
          if (alive) setProjects(Array.isArray(ps.items) ? ps.items : (ps || []))
        } catch (e) {
          console.error('Failed to load projects', e)
          if (alive) setProjects([])
        }
      })
      .catch(() => setC(null))
    return () => { alive = false }
  }, [id])

  // Resolve connection status when a candidate views another candidate
  useEffect(() => {
    async function fetchConnection() {
      if (!c || !user?.email || role !== 'candidate') return
      // if viewing own profile, skip
      if (c.email && user.email && c.email.toLowerCase() === user.email.toLowerCase()) {
        setConnStatus('self')
        return
      }
      try {
        const conns = await listConnections(user.email)
        const em = String(c.email || '').toLowerCase()
        let status = 'none'
        let idConn = null
        ;(conns.accepted || []).forEach((conn) => {
          if ((conn.email || '').toLowerCase() === em) {
            status = 'accepted'
            idConn = conn.id
          }
        })
        if (status === 'none') {
          ;(conns.pendingSent || []).forEach((conn) => {
            if ((conn.email || '').toLowerCase() === em) {
              status = 'pending-sent'
              idConn = conn.id
            }
          })
        }
        if (status === 'none') {
          ;(conns.pendingReceived || []).forEach((conn) => {
            if ((conn.email || '').toLowerCase() === em) {
              status = 'pending-received'
              idConn = conn.id
            }
          })
        }
        setConnStatus(status)
        setConnId(idConn)
      } catch (e) {
        console.error('Failed to load connection status', e)
        setConnStatus('none')
        setConnId(null)
      }
    }
    fetchConnection()
  }, [c, user?.email, role])

  const resumeUrl = c?.resumeUrl ?? null
  const resumeHref = resumeUrl ? `${API_URL}${resumeUrl}` : null
  const photoUrl = c?.photoUrl ? `${API_URL}${c.photoUrl}` : null

  const handleResumeUpload = async (file) => {
    if (!file || !c?.id) return
    try {
      setUploadBusy(true)
      const form = new FormData()
      form.append('file', file)
      const url = `/api/candidates/${c.id}/resume`
      const res = await fetch(url, { method: 'POST', body: form })
      const data = await res.json()
      if (data?.resumeUrl) {
        setC(prev => ({ ...(prev || {}), resumeUrl: data.resumeUrl }))
      }
      notifyInfo('Resume uploaded')
    } catch (e) {
      console.error(e)
      notifyInfo('Failed to upload resume')
    } finally {
      setUploadBusy(false)
    }
  }

    // load notes
  useEffect(()=>{ (async ()=>{ if(!c) return; try { const ns = await listNotes(c.id, email); setNotes(ns) } catch(e){ console.error(e) } })() }, [c?.id, email])

  if (!c) {
    return <div className="container py-10">Loading candidate…</div>
  }

  // Determine if current user is a candidate viewing another candidate. If so, restrict access until connection accepted.
  const isOtherCandidate = role === 'candidate' && c && c.email && email && c.email.toLowerCase() !== email.toLowerCase()

  // Determine if the candidate's email should be visible. Only show when connection is accepted or when
  // the current user is the candidate themselves. For recruiters and admins, the email will be hidden
  // unless the connection status is accepted. This helps protect user privacy.
  const emailVisible = (c.email && user && c.email.toLowerCase() === (user.email || '').toLowerCase()) || connStatus === 'accepted'

  // Determine if the resume should be visible.
  // A resume is visible if:
  // - the current user is the candidate themselves, OR
  // - a candidate is viewing another candidate and the connection has been accepted, OR
  // - the viewer is a recruiter-like role (recruiter / admin / advertiser).
  const isRecruiterLike = role === 'recruiter' || role === 'admin' || role === 'advertiser';
  const isOwnerCandidate =
    role === 'candidate' &&
    c.email &&
    user?.email &&
    c.email.toLowerCase() === user.email.toLowerCase();

  const resumeVisible =
    isOwnerCandidate ||
    (role === 'candidate' && connStatus === 'accepted') ||
    isRecruiterLike;

  // If candidate is viewing another candidate and connection is not yet resolved (not accepted), show limited view
  if (isOtherCandidate && connStatus !== 'accepted') {
    return (
      <div className="container py-10">
        <h1 className="text-xl font-bold">{c.name || 'Candidate'}</h1>
        {c.headline && <p className="opacity-80">{c.headline}</p>}
        {c.yearsExperience && (
          <p className="opacity-80">
            Experience: {c.yearsExperience} year{String(c.yearsExperience) === '1' ? '' : 's'}
          </p>
        )}
        <p className="mt-4 opacity-70">This profile is hidden until you connect.</p>
        {connStatus === 'none' && (
          <button
            className="btn btn-primary mt-4"
            onClick={async () => {
              try {
                await sendConnection(email, c.email)
                notifyInfo('Connection request sent')
                setConnStatus('pending-sent')
              } catch (e) {
                console.error('Failed to send connection request', e)
                alert(e.response?.data?.message || 'Could not send request')
              }
            }}
          >
            Connect
          </button>
        )}
        {connStatus === 'pending-sent' && <p className="mt-4 text-sm opacity-70">Connection request sent. Awaiting response.</p>}
        {connStatus === 'pending-received' && (
          <div className="mt-4 flex gap-2">
            <button
              className="btn btn-primary"
              onClick={async () => {
                try {
                  if (connId) await respondConnection(connId, 'accepted')
                  setConnStatus('accepted')
                } catch (e) {
                  console.error('Failed to accept connection', e)
                }
              }}
            >
              Accept
            </button>
            <button
              className="btn btn-outline"
              onClick={async () => {
                try {
                  if (connId) await respondConnection(connId, 'rejected')
                  setConnStatus('none')
                } catch (e) {
                  console.error('Failed to reject connection', e)
                }
              }}
            >
              Decline
            </button>
          </div>
        )}
      </div>
    )
  }

  return (
    <div className="container py-8">
      <div className="card">
        {photoUrl && (
          <img
            src={photoUrl}
            alt={c.name || 'Profile photo'}
            className="h-20 w-20 rounded-full object-cover border mb-4"
          />
        )}
        <h1 className="text-2xl font-bold">{c.name}</h1>
        <p className="opacity-80">{c.headline}</p>
        {c.yearsExperience && (
          <p className="opacity-80">Experience: {c.yearsExperience} year{String(c.yearsExperience) === '1' ? '' : 's'}</p>
        )}
        <p className="opacity-80">
          {c.location}
          {emailVisible && c.email && (
            <span> • {c.email}</span>
          )}
        </p>

        <div className="mt-2 flex flex-wrap gap-2">
          {(c.skills || []).map(s => (
            <span key={s} className="text-sm px-3 py-1 rounded-full border border-zinc-300 dark:border-zinc-700">
              {s}
            </span>
          ))}
        </div>

        <div className="mt-4 flex flex-wrap gap-3 items-center">
          <button
            className="btn btn-outline"
            onClick={async () => {
              // Only recruiters can shortlist candidates. Candidates must switch roles first.
              if (role !== 'recruiter') return notifyInfo('Switch role to Recruiter to shortlist.')
              try {
                await addShortlist(email, c.id)
                notifyInfo('Shortlisted!')
              } catch (err) {
                console.error('Failed to add to shortlist', err)
                notifyInfo('Could not shortlist candidate')
              }
            }}
          >
            Add to Shortlist
          </button>

          {/* Show resume download link only when resume is visible according to privacy rules */}
          {resumeHref && resumeVisible && (
            <a
              href={resumeHref}
              target="_blank"
              rel="noreferrer"
              className="btn btn-outline"
              download
            >
              View Resume
            </a>
          )}

          {isOwnerCandidate && (
            <label className="text-sm opacity-80 inline-flex items-center gap-2">
              <span>Upload/Update Resume (PDF)</span>
              <input
                type="file"
                accept="application/pdf"
                onChange={e => handleResumeUpload(e.target.files?.[0])}
                disabled={uploadBusy}
                className="block"
              />
            </label>
          )}
        </div>
      </div>

      <h2 className="text-xl font-semibold mt-6">Projects</h2>
      <div className="mt-4 grid md:grid-cols-2 gap-6">
        {(projects || []).map(p => (
          <div key={p.id}>
            <ProjectCard p={p} />
            {role === 'candidate' && (
              <button
                className="mt-2 text-sm underline"
                onClick={async () => {
                  const list = await fetchCandidates({ q: email })
                  const me = list.find(cc => (cc.email || '').toLowerCase() === email.toLowerCase())
                  if (!me) return notifyInfo('Create your profile via Upload Project first.')
                  await saveProject(me.id, c.id, p.id)
                  notifyInfo('Saved project!')
                }}
              >
                Save Project
              </button>
            )}
          </div>
        ))}
            </div>

      {/* Recruiter-only notes + export */}
      {role==='recruiter' && (
        <div className="mt-8 card">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-semibold">Candidate Notes</h3>
            
          </div>
          <div className="mt-3">
            <div className="flex gap-2">
              <input value={noteText} onChange={e=>setNoteText(e.target.value)} placeholder="Add a note…" className="rounded-xl border px-3 py-2 flex-1"/>
              <button className="btn btn-outline" onClick={async()=>{ if(!noteText) return; const n = await addNote(c.id, { ownerEmail: email, text: noteText }); setNotes([n, ...notes]); setNoteText('') }}>Add</button>
            </div>
            <ul className="mt-3 space-y-2">
              {notes.map(n => (
                <li key={n.id} className="rounded-xl border border-zinc-200 dark:border-zinc-800 p-3 flex justify-between">
                  <div className="text-sm"><span className="opacity-60">{new Date(n.createdAt).toLocaleString()}</span> — {n.text}</div>
                  <button className="opacity-60 hover:opacity-100" onClick={async()=>{ await deleteNote(c.id, n.id); setNotes(notes.filter(x=>x.id!==n.id)) }}>✕</button>
                </li>
              ))}
              {notes.length===0 && <li className="opacity-60 text-sm">No notes yet.</li>}
            </ul>
          </div>
        </div>
      )}
    </div>
  )
}

