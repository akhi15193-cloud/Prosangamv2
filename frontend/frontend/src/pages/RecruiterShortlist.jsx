import { useEffect, useState } from 'react'
// framer-motion removed to avoid missing dependency.  No animation wrapper is used.
import { Link } from 'react-router-dom'
import { useAuth } from '../store/auth'
import { getShortlist, updateShortlistStatus, removeShortlist } from '../services/shortlist'
import { getRecruiterJobs, getJobApplications, updateApplicationStatus } from '../services/jobs'

// Status pipeline for general shortlist (not tied to a particular job)
const STATUS = ["New","Contacted","Interviewing","Offered","Hired","Rejected"]

export default function RecruiterShortlist() {
  const { user } = useAuth()
  const email = user?.email || ''
  // Global shortlist items (candidates saved from search or manually added)
  const [items, setItems] = useState([])
  // Job-specific shortlists: array of { job, applications: [{ id, name, email, location, headline, status }] }
  const [jobLists, setJobLists] = useState([])
  const [loading, setLoading] = useState(true)

  // View filter: all, job (only job-specific), project (only general shortlist)
  const [viewFilter, setViewFilter] = useState('all')
  // Search query to filter candidates by name/email/headline
  const [search, setSearch] = useState('')
  // Job filter to filter job-specific shortlists by job title
  const [jobFilter, setJobFilter] = useState('')

  const load = async () => {
    if (!email) return
    setLoading(true)
    try {
      // Load global shortlist (candidates saved via Add to Shortlist)
      const data = await getShortlist(email)
      setItems(Array.isArray(data) ? data : [])
      // Load recruiter's jobs and build job-specific shortlist (only Shortlisted applications)
      const jobs = await getRecruiterJobs(email)
      const lists = await Promise.all(
        (Array.isArray(jobs) ? jobs : []).map(async (job) => {
          try {
            const apps = await getJobApplications(job.id)
            // Only keep candidates with status "Shortlisted"
            const shortlisted = (Array.isArray(apps) ? apps : []).filter((a) => a.status === 'Shortlisted')
            return { job, applications: shortlisted }
          } catch (e) {
            console.error('Failed to load applications for job', job.id, e)
            return { job, applications: [] }
          }
        }),
      )
      setJobLists(lists)
    } finally {
      setLoading(false)
    }
  }

  useEffect(()=>{ load() }, [email])

  const onStatus = async (id, status) => {
    await updateShortlistStatus(email, id, status)
    setItems(prev => prev.map(x => x.id === id ? { ...x, shortlistStatus: status } : x))
  }

  const onRemove = async (id) => {
    await removeShortlist(email, id)
    setItems(prev => prev.filter(x => x.id !== id))
  }

  if (!email) return <div className="container py-10">Login as a recruiter to view shortlist.</div>
  if (loading) return <div className="container py-10">Loading shortlist…</div>

  // Compute status counts for the general shortlist to display an overview
  const generalStatusCounts = STATUS.reduce((acc, s) => {
    acc[s] = items.filter((c) => (c.shortlistStatus || 'New') === s).length
    return acc
  }, {})

  return (
    // Use a standard div instead of motion.div; animations removed.
    <div className="container py-8 space-y-6">
      {/* Header and filters */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">My Shortlist</h1>
          <p className="opacity-70 text-sm">Manage your shortlisted candidates</p>
          <p className="opacity-60 text-xs mt-1">
            Use the view selector to switch between job‑specific and general shortlists. Use the search box to filter by candidate name, email or headline.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-4">
          <div>
            <label className="mr-2 text-sm">View:</label>
            <select value={viewFilter} onChange={(e) => setViewFilter(e.target.value)} className="border rounded-md px-2 py-1 text-sm">
              <option value="all">All</option>
              <option value="job">By Job</option>
              <option value="project">General</option>
            </select>
          </div>
          {/* Job filter: show only when viewing job lists */}
          {viewFilter !== 'project' && jobLists.length > 0 && (
            <div>
              <label className="mr-2 text-sm">Job:</label>
              <select
                value={jobFilter}
                onChange={(e) => setJobFilter(e.target.value)}
                className="border rounded-md px-2 py-1 text-sm"
              >
                <option value="">All Jobs</option>
                {Array.from(new Set(jobLists.map((jl) => jl.job.title))).map((title) => (
                  <option key={title} value={title}>
                    {title}
                  </option>
                ))}
              </select>
            </div>
          )}
          <div>
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search candidates or job titles…"
              className="border rounded-md px-2 py-1 text-sm"
            />
          </div>
        </div>
      </div>

      {/* General shortlist status overview chips */}
      {viewFilter !== 'job' && (
        <div className="mt-4 flex flex-wrap gap-2">
          {Object.entries(generalStatusCounts).map(([status, count]) => (
            <span
              key={status}
              className="px-3 py-1 rounded-full text-xs"
              style={{ backgroundColor: '#DCFCE7', color: '#166534' }}
            >
              {status}: {count}
            </span>
          ))}
        </div>
      )}

      {/* Job-specific shortlists */}
      {jobLists.length > 0 && viewFilter !== 'project' && (
        <div className="space-y-8">
          {jobLists
            .filter(({ job }) => !jobFilter || job.title === jobFilter)
            .map(({ job, applications }) => {
            // Filter applications by search text
            const filtered = applications.filter((app) => {
              const s = search.toLowerCase()
              return (
                !s ||
                (app.name || '').toLowerCase().includes(s) ||
                (app.email || '').toLowerCase().includes(s) ||
                (app.headline || '').toLowerCase().includes(s)
              )
            })
            return (
              <div key={job.id} className="card">
                <h2 className="text-lg font-semibold">
                  {job.title} <span className="opacity-70 text-sm">@ {job.company}</span>
                </h2>
                <p className="opacity-70 text-sm">
                  {filtered.length} shortlisted candidate{filtered.length === 1 ? '' : 's'}
                </p>
                {filtered.length ? (
                  <div className="mt-3 overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="text-left border-b">
                          <th className="py-2 pr-4">Candidate</th>
                          <th className="py-2 pr-4">Email</th>
                          <th className="py-2 pr-4">Location</th>
                          <th className="py-2 pr-4">Headline</th>
                          <th className="py-2 pr-4">Status</th>
                          <th className="py-2 pr-4">Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filtered.map((app) => (
                          <tr key={app.id} className="border-b align-top">
                            <td className="py-2 pr-4">
                              <div className="font-medium">{app.name}</div>
                              <Link to={`/candidates/${app.id}`} className="underline text-xs">View profile</Link>
                            </td>
                            <td className="py-2 pr-4 break-all">{app.email}</td>
                            <td className="py-2 pr-4">{app.location}</td>
                            <td className="py-2 pr-4">{app.headline}</td>
                            <td className="py-2 pr-4">
                              <select
                                value={app.status || 'Shortlisted'}
                                onChange={async (e) => {
                                  const newStatus = e.target.value
                                  await updateApplicationStatus(job.id, app.id, newStatus)
                                  // Update jobLists state locally
                                  setJobLists((prev) =>
                                    prev.map((jl) =>
                                      jl.job.id === job.id
                                        ? {
                                            ...jl,
                                            applications: jl.applications
                                              .map((a) => (a.id === app.id ? { ...a, status: newStatus } : a))
                                              .filter((a) => a.status === 'Shortlisted'),
                                          }
                                        : jl,
                                    ),
                                  )
                                  // If moved away from Shortlisted, also remove from global shortlist (and update global items)
                                  if (newStatus !== 'Shortlisted') {
                                    try {
                                      await removeShortlist(email, app.id)
                                    } catch (e) {
                                      /* ignore */
                                    }
                                    setItems((prev) => prev.filter((c) => c.id !== app.id))
                                  } else {
                                    // Add to global shortlist if not already present
                                    if (!items.some((c) => c.id === app.id)) {
                                      try {
                                        const added = await getShortlist(email)
                                        setItems(Array.isArray(added) ? added : [])
                                      } catch (e) {
                                        console.error('Failed to refresh shortlist', e)
                                      }
                                    }
                                  }
                                }}
                                className="rounded-xl border px-2 py-1"
                              >
                                <option value="Applied">Applied</option>
                                <option value="Shortlisted">Shortlisted</option>
                                <option value="Rejected">Rejected</option>
                                <option value="Selected">Selected</option>
                              </select>
                            </td>
                            <td className="py-2 pr-4 space-x-2">
                              <Link to={`/messages?candidateId=${app.id}`} className="underline text-xs">Message</Link>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <p className="opacity-70 text-sm mt-2">No shortlisted candidates for this job.</p>
                )}
              </div>
            )
          })}
        </div>
      )}

      {/* Global shortlist */}
      {viewFilter !== 'job' && (
        <div>
          <h2 className="text-lg font-semibold">General Shortlist</h2>
          <p className="opacity-70 text-sm">Candidates you've saved outside of specific job applications</p>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left border-b">
                  <th className="py-2 pr-4">Candidate</th>
                  <th className="py-2 pr-4">Email</th>
                  <th className="py-2 pr-4">Location</th>
                  <th className="py-2 pr-4">Headline</th>
                  <th className="py-2 pr-4">Status</th>
                  <th className="py-2 pr-4">Actions</th>
                </tr>
              </thead>
              <tbody>
                {items
                  .filter((c) => {
                    const s = search.toLowerCase()
                    return (
                      !s ||
                      (c.name || '').toLowerCase().includes(s) ||
                      (c.email || '').toLowerCase().includes(s) ||
                      (c.headline || '').toLowerCase().includes(s)
                    )
                  })
                  .map((c) => (
                    <tr key={c.id} className="border-b align-top">
                      <td className="py-2 pr-4">
                        <div className="font-medium">{c.name}</div>
                        <Link to={`/candidates/${c.id}`} className="underline text-xs">View profile</Link>
                      </td>
                      <td className="py-2 pr-4 break-all">{c.email}</td>
                      <td className="py-2 pr-4">{c.location}</td>
                      <td className="py-2 pr-4">{c.headline}</td>
                      <td className="py-2 pr-4">
                        <select
                          value={c.shortlistStatus || 'New'}
                          onChange={(e) => onStatus(c.id, e.target.value)}
                          className="rounded-xl border px-2 py-1"
                        >
                          {STATUS.map((s) => (
                            <option key={s} value={s}>
                              {s}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-2 pr-4 space-x-2">
                        <button onClick={() => onRemove(c.id)} className="btn btn-outline">
                          Remove
                        </button>
                        <Link to={`/messages?candidateId=${c.id}`} className="underline text-xs">Message</Link>
                      </td>
                    </tr>
                  ))}
                {items.filter((c) => {
                  const s = search.toLowerCase()
                  return (
                    !s ||
                    (c.name || '').toLowerCase().includes(s) ||
                    (c.email || '').toLowerCase().includes(s) ||
                    (c.headline || '').toLowerCase().includes(s)
                  )
                }).length === 0 && (
                  <tr>
                    <td colSpan="6" className="py-6 opacity-70">
                      No candidates in your general shortlist yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  )
}
