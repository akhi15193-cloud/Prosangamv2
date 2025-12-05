import Swal from 'sweetalert2'
import { useEffect, useState } from 'react'
import { useAuth } from '../store/auth'
import { listConnections, sendConnection, respondConnection } from '../services/connections'
import { fetchCandidates } from '../services/candidates'
import { fetchSkills } from '../services/skills'
import { fetchLocations } from '../services/locations'
import SearchableSelect from '../components/SearchableSelect'
import { useNavigate } from 'react-router-dom'
import { Link } from 'react-router-dom'

/**
 * Connections
 *
 * This page provides a social networking feature for ProSangam users. Candidates and recruiters can
 * send connection requests to one another, accept or decline incoming requests, and see a list of
 * their existing connections. Only after a connection is accepted can users view each other's
 * profiles or chat (for candidate–candidate connections). Recruiters and admins do not need to
 * connect to view candidate profiles but may still send requests for collaboration.
 */
export default function Connections() {
  const { user, role } = useAuth()
  const [cons, setCons] = useState({ pendingSent: [], pendingReceived: [], accepted: [] })
  const [query, setQuery] = useState('')
  const [searchResults, setSearchResults] = useState([])
  const [loadingResults, setLoadingResults] = useState(false)
  const [errMsg, setErrMsg] = useState('')

  // Autocomplete options for search
  const [nameOptions, setNameOptions] = useState([])
  // Filters: skill, location, experience range
  const [skillFilter, setSkillFilter] = useState('')
  const [locationFilter, setLocationFilter] = useState('')
  const [expMin, setExpMin] = useState('')
  const [expMax, setExpMax] = useState('')
  // Options for skills and locations suggestions
  const [skillOptions, setSkillOptions] = useState([])
  const [locationOptions, setLocationOptions] = useState([])

  const navigate = useNavigate()

  function showSuccessPopup(title, text) {
    Swal.fire({
      title: title || 'Connection request sent!',
      text: text || 'Your request has been delivered.',
      icon: 'success',
      background: '#0b0f19',
      color: '#e5e7eb',
      confirmButtonText: 'Great',
      confirmButtonColor: '#22c55e',
      showClass: { popup: 'swal2-show' },
      hideClass: { popup: 'swal2-hide' },
      customClass: {
        popup: 'rounded-2xl shadow-2xl',
        title: 'text-lg',
        confirmButton: 'rounded-xl'
      }
    })
  }
  function showGlassPopup(config = {}) {
    const { title, text, icon, timer } = config || {};
    Swal.fire({
      title: title || 'Notice',
      text: text || '',
      icon: icon || 'info',
      background: '#0b0f19',
      color: '#e5e7eb',
      timer,
      showConfirmButton: !timer,
      confirmButtonText: 'Ok',
      confirmButtonColor: '#22c55e',
      customClass: { popup: 'rounded-2xl shadow-2xl' }
    });
  }

  function showErrorPopup(message) {
    Swal.fire({
      title: 'Failed to send',
      text: message || 'Please try again.',
      icon: 'error',
      background: '#0b0f19',
      color: '#e5e7eb',
      confirmButtonText: 'Ok',
      confirmButtonColor: '#ef4444',
      customClass: { popup: 'rounded-2xl shadow-2xl' }
    })
  }

  useEffect(() => {
    if (user?.email) {
      loadConnections()
    }
    // Preload names for autocomplete on mount
    ;(async () => {
      try {
        // Preload candidates list for name suggestions and for skills/location suggestions
        const list = await fetchCandidates({})
        const names = Array.isArray(list) ? list.map((c) => c.name || '').filter(Boolean) : []
        setNameOptions(names)
      } catch (e) {
        console.error('Failed to preload candidate names', e)
      }
      // Load skills and locations lists for suggestions
      try {
        const skillsData = await fetchSkills()
        const allSkills = []
        if (skillsData?.tech) allSkills.push(...skillsData.tech)
        if (skillsData?.nonTech) allSkills.push(...skillsData.nonTech)
        setSkillOptions(allSkills)
        const locs = await fetchLocations()
        setLocationOptions(Array.isArray(locs) ? locs : [])
      } catch (e) {
        console.error('Failed to preload skills or locations', e)
      }
    })()
  }, [user?.email])

  async function loadConnections() {
    try {
      const data = await listConnections(user.email)
      const safe = {
        pendingSent: Array.isArray(data?.pendingSent) ? data.pendingSent : [],
        pendingReceived: Array.isArray(data?.pendingReceived) ? data.pendingReceived : [],
        accepted: Array.isArray(data?.accepted) ? data.accepted : [],
      }
      setCons(safe)
    } catch (e) {
      console.error('Failed to load connections', e)
      setCons({ pendingSent: [], pendingReceived: [], accepted: [] })
    }
  }

  async function handleAccept(conn) {
    try {
      const res = await respondConnection(conn.id, 'accepted', conn.email, user.email);
      if (!res?.ok) {
        showGlassPopup({
          title: 'Could not accept',
          text: res?.message || 'Please try again.',
          icon: 'error',
        });
        return;
      }
      await loadConnections();
    } catch (e) {
      console.error('Failed to accept connection', e);
      showGlassPopup({
        title: 'Error',
        text: 'Failed to accept connection.',
        icon: 'error',
      });
    }
  }

  async function handleReject(conn) {
    try {
      const res = await respondConnection(conn.id, 'rejected', conn.email, user.email);
      if (!res?.ok) {
        showGlassPopup({
          title: 'Could not decline',
          text: res?.message || 'Please try again.',
          icon: 'error',
        });
        return;
      }
      await loadConnections();
    } catch (e) {
      console.error('Failed to reject connection', e);
      showGlassPopup({
        title: 'Error',
        text: 'Failed to decline connection.',
        icon: 'error',
      });
    }
  }

  async function handleSend(toEmail) {
    if (!user?.email) return
    try {
      setErrMsg('')
      await sendConnection(user.email, toEmail)
      await loadConnections()
    } catch (e) {
      console.error('Failed to send connection request', e)
      const msg = e.response?.data?.message || 'Could not send request'
      setErrMsg(msg)
    }
  }

  async function handleSearch(e) {
    e?.preventDefault && e.preventDefault()
    if (!query.trim()) {
      setSearchResults([])
      return
    }
    try {
      setLoadingResults(true)
      setErrMsg('')
      // Pass filters to API if present. Back-end supports q, skill, location; experience filtering will be done client-side.
      const params = { q: query.trim() }
      if (skillFilter) params.skill = skillFilter
      if (locationFilter) params.location = locationFilter
      const results = await fetchCandidates(params)
      // Normalize to array and filter out current user
      const list = Array.isArray(results) ? results : []
      const filtered = list.filter((c) => (c.email || '').toLowerCase() !== (user?.email || '').toLowerCase())
      // Client-side filter by experience range if provided
      let expFiltered = filtered
      expFiltered = expFiltered.filter((cand) => {
        const years = parseFloat(cand.yearsExperience || cand.experience || '')
        // Both min and max provided
        if (expMin && expMax) {
          const minVal = parseFloat(expMin)
          const maxVal = parseFloat(expMax)
          if (!isNaN(years) && !isNaN(minVal) && !isNaN(maxVal)) {
            return years >= minVal && years <= maxVal
          }
          return true
        }
        // Only min provided
        if (expMin) {
          const minVal = parseFloat(expMin)
          if (!isNaN(years) && !isNaN(minVal)) {
            return years >= minVal
          }
          return true
        }
        // Only max provided
        if (expMax) {
          const maxVal = parseFloat(expMax)
          if (!isNaN(years) && !isNaN(maxVal)) {
            return years <= maxVal
          }
          return true
        }
        return true
      })
      setSearchResults(expFiltered)
    } catch (e) {
      console.error('Failed to search candidates', e)
      setErrMsg('Could not perform search')
      setSearchResults([])
    } finally {
      setLoadingResults(false)
    }
  }

  // Helper to determine connection status between current user and a candidate email
  function getStatus(email) {
    const em = (email || '').toLowerCase()
    if (cons.accepted.some((c) => c.email.toLowerCase() === em)) return 'accepted'
    if (cons.pendingSent.some((c) => c.email.toLowerCase() === em)) return 'pending-sent'
    if (cons.pendingReceived.some((c) => c.email.toLowerCase() === em)) return 'pending-received'
    return 'none'
  }

  // Navigate to a candidate profile by email. Looks up the candidate ID on demand.
  async function handleViewProfileByEmail(email) {
    try {
      const list = await fetchCandidates({ q: email })
      const arr = Array.isArray(list) ? list : []
      const found = arr.find((c) => (c.email || '').toLowerCase() === String(email || '').toLowerCase())
      if (found) {
        navigate(`/candidates/${found.id}`)
      }
    } catch (e) {
      console.error('Failed to load candidate by email', e)
    }
  }

  // Navigate to message page for recruiter to candidate by email (resolves candidate ID)
  async function handleMessageRecruiterByEmail(email) {
    try {
      const list = await fetchCandidates({ q: email })
      const arr = Array.isArray(list) ? list : []
      const found = arr.find((c) => (c.email || '').toLowerCase() === String(email || '').toLowerCase())
      if (found) {
        navigate(`/messages?candidateId=${found.id}`)
      }
    } catch (e) {
      console.error('Failed to resolve candidate for messaging', e)
    }
  }

  if (!user) {
    return <div className="container py-10">Please log in to manage connections.</div>
  }
  return (
    <div className="container py-8 space-y-8">
      <div>
        <h1 className="text-2xl font-bold mb-2">Connections</h1>
        <p className="opacity-70 mb-4">Manage your professional network. Search for users by skills, projects or email to send connection requests.</p>
        <form onSubmit={handleSearch} className="grid md:grid-cols-6 gap-2 mb-4">
          {/* Keyword / name search */}
          <div className="col-span-2">
            <input
              type="text"
              className="border rounded-md px-3 py-2 w-full"
              placeholder="Search by name, email or projects…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              list="connectionNameSuggestions"
            />
            <datalist id="connectionNameSuggestions">
              {nameOptions.map((n, i) => (
                <option key={`conn-${i}`} value={n} />
              ))}
            </datalist>
          </div>
          {/* Skill filter */}
          <div>
            {/* Use SearchableSelect for skills to prevent datalist overflow */}
            <SearchableSelect
              options={skillOptions}
              value={skillFilter}
              onChange={(val) => setSkillFilter(val)}
              placeholder="Skill (e.g., React)"
            />
          </div>
          {/* Location filter */}
          <div>
            {/* Use SearchableSelect for locations to prevent datalist overflow */}
            <SearchableSelect
              options={locationOptions}
              value={locationFilter}
              onChange={(val) => setLocationFilter(val)}
              placeholder="Location"
            />
          </div>
          {/* Experience range filters */}
          <div>
            <input
              type="number"
              min="0"
              max="50"
              className="border rounded-md px-3 py-2 w-full"
              placeholder="Exp min"
              value={expMin}
              onChange={(e) => setExpMin(e.target.value)}
            />
          </div>
          <div>
            <input
              type="number"
              min="0"
              max="50"
              className="border rounded-md px-3 py-2 w-full"
              placeholder="Exp max"
              value={expMax}
              onChange={(e) => setExpMax(e.target.value)}
            />
          </div>
          <div className="flex items-center">
            <button className="btn btn-primary w-full" type="submit" disabled={loadingResults}>Search</button>
          </div>
        </form>
        {errMsg && <p className="text-red-500 text-sm mb-4">{errMsg}</p>}
        {loadingResults && <p className="text-sm opacity-70">Searching…</p>}
        {Array.isArray(searchResults) && searchResults.length > 0 && (
          <div className="mt-4">
            <h2 className="text-lg font-semibold mb-2">Search Results</h2>
            <ul className="space-y-3">
              {searchResults.map((cand) => {
                const status = getStatus(cand.email)
                return (
                  <li key={cand.id} className="border rounded-md p-3 flex flex-col md:flex-row md:items-center md:justify-between">
                    <div>
                      <div className="font-medium">{cand.name || cand.email}</div>
                      {cand.headline && <div className="text-sm opacity-70">{cand.headline}</div>}
                      {cand.location && <div className="text-sm">{cand.location}</div>}
                    </div>
                    <div className="mt-2 md:mt-0 flex gap-2 items-center">
                      {status === 'accepted' && (
                        <>
                          <Link
                            to={role === 'recruiter' ? `/candidates/${cand.id}` : `/candidates/${cand.id}`}
                            className="text-sm underline"
                          >
                            View Profile
                          </Link>
                          <Link
                            to={role === 'recruiter' ? `/messages?candidateId=${cand.id}` : `/messages?recruiterEmail=${encodeURIComponent(cand.email)}`}
                            className="btn btn-outline text-sm"
                          >
                            Message
                          </Link>
                        </>
                      )}
                      {status === 'pending-received' && (
                        <span className="text-sm opacity-70">Pending your response</span>
                      )}
                      {status === 'pending-sent' && <span className="text-sm opacity-70">Request sent</span>}
                      {status === 'none' && (
                        <button
                          className="btn btn-outline text-sm"
                          onClick={async () => {
                          try {
                            const auth = JSON.parse(localStorage.getItem('auth') || '{}');
                            const fromId = auth?.user?._id || auth?.user?.id;
                            if (!fromId) {
                              showGlassPopup({
                                title: 'Invalid request',
                                text: 'User id missing.',
                                icon: 'error',
                              });
                              return;
                            }
                            const toId = cand?.email || cand?.id || cand?._id;
                            if (!toId) {
                              showGlassPopup({
                                title: 'Invalid request',
                                text: 'Target user id missing.',
                                icon: 'error',
                              });
                              return;
                            }
                            const res = await sendConnection(toId);
                            if (!res?.ok) {
                              showGlassPopup({
                                title: 'Request not sent',
                                text: res?.message || 'Please login again.',
                                icon: 'error',
                              });
                            } else {
                              showGlassPopup({
                                title: 'Connection request sent',
                                text: `You’ve requested to connect with ${cand?.name || 'user'}.`,
                                icon: 'success',
                                timer: 1500,
                              });
                              await loadConnections();
                            }
                          } catch (err) {
                            console.error('Failed to send connection', err);
                            showGlassPopup({
                              title: 'Error',
                              text: 'Something went wrong while sending request.',
                              icon: 'error',
                            });
                          }
                        }}
                        >
                          Connect
                        </button>
                      )}
                    </div>
                  </li>
                )
              })}
            </ul>
          </div>
        )}
      </div>
      {/* Pending received requests */}
      {Array.isArray(cons.pendingReceived) && cons.pendingReceived.length > 0 && (
        <div>
          <h2 className="text-lg font-semibold mb-2">Requests to You</h2>
          <ul className="space-y-3">
            {cons.pendingReceived.map((c) => (
              <li key={c.id} className="border rounded-md p-3 flex flex-col md:flex-row md:items-center md:justify-between">
                <div>
                  <div className="font-medium">{c.name}</div>
                  <div className="text-sm opacity-70">{c.role}</div>
                </div>
                <div className="mt-2 md:mt-0 flex gap-2">
                  <button className="btn btn-primary text-sm" onClick={() => handleAccept(c)}>Accept</button>
                  <button className="btn btn-outline text-sm" onClick={() => handleReject(c)}>Decline</button>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
      {/* Pending sent requests */}
      {Array.isArray(cons.pendingSent) && cons.pendingSent.length > 0 && (
        <div>
          <h2 className="text-lg font-semibold mb-2">Requests You Sent</h2>
          <ul className="space-y-3">
            {cons.pendingSent.map((c) => (
              <li key={c.id} className="border rounded-md p-3 flex justify-between">
                <div>
                  <div className="font-medium">{c.name}</div>
                  <div className="text-sm opacity-70">{c.role}</div>
                </div>
                <div className="text-sm opacity-70 self-center">Awaiting response</div>
              </li>
            ))}
          </ul>
        </div>
      )}
      {/* Accepted connections */}
      {cons.accepted.length > 0 && (
        <div>
          <h2 className="text-lg font-semibold mb-2">Your Connections</h2>
          <ul className="space-y-3">
            {cons.accepted.map((c) => (
              <li key={c.id} className="border rounded-md p-3 flex flex-col md:flex-row md:items-center md:justify-between">
                <div>
                  <div className="font-medium">{c.name}</div>
                  <div className="text-sm opacity-70">{c.role}</div>
                </div>
                <div className="mt-2 md:mt-0 flex gap-2 items-center">
                  <button
                    onClick={() => handleViewProfileByEmail(c.email)}
                    className="text-sm underline"
                  >
                    View Profile
                  </button>
                  {role === 'recruiter' ? (
                    <button
                      className="btn btn-outline text-sm"
                      onClick={() => handleMessageRecruiterByEmail(c.email)}
                    >
                      Message
                    </button>
                  ) : (
                    <Link
                      to={`/messages?recruiterEmail=${encodeURIComponent(c.email)}`}
                      className="btn btn-outline text-sm"
                    >
                      Message
                    </Link>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}