import { notifySuccess, notifyError, notifyInfo } from '../utils/notify';
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { fetchJobs } from '../services/jobs'
import { fetchCandidates } from '../services/candidates'
import { fetchProjects } from '../services/projects'
import { useAuth } from '../store/auth'

/**
 * Global search across jobs, candidates and projects. Users can enter a single
 * query and receive results grouped by entity. Only available to authenticated
 * users (candidates, recruiters or admins).
 */
export default function SearchAll() {
  const { user } = useAuth()
  const [query, setQuery] = useState('')
  const [loading, setLoading] = useState(false)
  const [jobs, setJobs] = useState([])
  const [cands, setCands] = useState([])
  const [projects, setProjects] = useState([])

  // Perform a global search across jobs, candidates and projects. Results are
  // returned in arrays of objects. For projects, we only show top 10 results.
  const runSearch = async () => {
    if (!query.trim()) return
    setLoading(true)
    try {
      const [js, cs, ps] = await Promise.all([
        fetchJobs({ q: query, limit: 10 }),
        fetchCandidates({ q: query }),
        fetchProjects({ q: query, limit: 10 }),
      ])
      setJobs(Array.isArray(js) ? js : [])
      setCands(Array.isArray(cs) ? cs : [])
      setProjects(Array.isArray(ps?.items) ? ps.items : (Array.isArray(ps) ? ps : []))
    } catch (err) {
      console.error('Failed global search', err)
      notifyInfo('Search failed')
    } finally {
      setLoading(false)
    }
  }

  if (!user) {
    return (
      <div className="container py-10">
        <h1 className="text-2xl font-bold">Please log in</h1>
        <p className="mt-2">You must be logged in to use the global search.</p>
        <Link to="/login" className="btn btn-primary mt-4">Login</Link>
      </div>
    )
  }

  return (
    <div className="container py-10 space-y-6">
      <div className="flex flex-col md:flex-row items-center gap-4">
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') runSearch() }}
          placeholder="Search jobs, candidates and projects…"
          className="flex-1 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-4 py-2"
        />
        <button className="btn btn-primary" onClick={runSearch} disabled={loading}>
          {loading ? 'Searching…' : 'Search'}
        </button>
      </div>

      {loading && <p>Searching…</p>}

      {!loading && query && (
        <div className="space-y-8">
          {/* Jobs section */}
          <div>
            <h2 className="text-lg font-semibold mb-2">Jobs</h2>
            {jobs.length === 0 ? (
              <p className="text-sm opacity-70">No jobs found.</p>
            ) : (
              <ul className="space-y-4">
                {jobs.map((j, idx) => (
                  <li
                    key={j.id || idx}
                    className="card p-4 animate-slideUp"
                  >
                    <Link to={`/jobs/${j.id}`} className="font-semibold text-base">
                      {j.title} <span className="opacity-60 text-sm">@ {j.company}</span>
                    </Link>
                    <p className="text-sm opacity-70 mt-0.5">{j.location} • {j.type}</p>
                    {/* Job tags */}
                    <div className="mt-2 flex flex-wrap gap-2">
                      {(j.tags || []).slice(0, 3).map((t) => (
                        <span
                          key={t}
                          className="text-xs px-2 py-0.5 rounded-full bg-zinc-100 dark:bg-zinc-800/60 border border-zinc-300 dark:border-zinc-700"
                        >
                          {t}
                        </span>
                      ))}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
          {/* Candidates section */}
          <div>
            <h2 className="text-lg font-semibold mb-2">Candidates</h2>
            {cands.length === 0 ? (
              <p className="text-sm opacity-70">No candidates found.</p>
            ) : (
              <ul className="space-y-4">
                {cands.map((c, idx) => (
                  <li
                    key={c.id || idx}
                    className="card p-4 animate-slideUp"
                  >
                    <Link to={`/candidates/${c.id}`} className="font-semibold text-base">
                      {c.name}
                    </Link>
                    <p className="text-sm opacity-70 mt-0.5">{c.headline || c.summary || '-'}</p>
                    <p className="text-xs opacity-50 mt-0.5">{c.location}</p>
                    {/* Skills tags */}
                    <div className="mt-2 flex flex-wrap gap-2">
                      {(c.skills || []).slice(0, 4).map((s) => (
                        <span
                          key={s}
                          className="text-xs px-2 py-0.5 rounded-full bg-zinc-100 dark:bg-zinc-800/60 border border-zinc-300 dark:border-zinc-700"
                        >
                          {s}
                        </span>
                      ))}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
          {/* Projects section */}
          <div>
            <h2 className="text-lg font-semibold mb-2">Projects</h2>
            {projects.length === 0 ? (
              <p className="text-sm opacity-70">No projects found.</p>
            ) : (
              <ul className="space-y-4">
                {projects.map((p, idx) => (
                  <li
                    key={p.id || idx}
                    className="card p-4 animate-slideUp"
                  >
                    <Link to={`/projects/${p.id}`} className="font-semibold text-base">
                      {p.title}
                    </Link>
                    <p className="text-sm opacity-70 mt-0.5">{p.description || '-'}</p>
                    {/* Tech tags */}
                    <div className="mt-2 flex flex-wrap gap-2">
                      {(p.tech || []).slice(0, 4).map((t) => (
                        <span
                          key={t}
                          className="text-xs px-2 py-0.5 rounded-full bg-zinc-100 dark:bg-zinc-800/60 border border-zinc-300 dark:border-zinc-700"
                        >
                          {t}
                        </span>
                      ))}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  )
}