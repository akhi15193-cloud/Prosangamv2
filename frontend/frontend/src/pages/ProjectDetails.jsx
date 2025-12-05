import { useEffect, useState } from 'react'
import { useParams, Link } from 'react-router-dom'
import { fetchProject } from '../services/projects'

const API_URL = import.meta.env.VITE_API_URL || ''

export default function ProjectDetails(){
  const { id } = useParams()
  const [p, setP] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(()=>{
    let alive = true
    fetchProject(id).then(data => { if (alive) setP(data) }).finally(()=> setLoading(false))
    return () => { alive = false }
  }, [id])

  if (loading) return <div className="container py-10">Loading project…</div>
  if (!p) return <div className="container py-10">Project not found.</div>

  const resumeHref = p.candResumeUrl ? (p.candResumeUrl?.startsWith('http') ? p.candResumeUrl : `${API_URL}${p.candResumeUrl}`) : null

  return (
    <div className="container py-10 grid md:grid-cols-3 gap-6">
      <div className="md:col-span-2">
        <div className="card">
          <h1 className="text-2xl md:text-3xl font-bold">{p.title}</h1>
          <div className="mt-2 text-sm opacity-70">Category: {p.category || '—'}</div>
          <div className="mt-4 prose dark:prose-invert">
            <p>{p.description}</p>
          </div>

          <div className="mt-6 grid md:grid-cols-2 gap-6">
            <div>
              <h3 className="text-lg font-semibold">Responsibilities</h3>
              <ul className="list-disc ml-6 mt-2">
                {(p.responsibilities||[]).map((r,i)=>(<li key={i}>{r}</li>))}
              </ul>
            </div>
            <div>
              <h3 className="text-lg font-semibold">Outcomes</h3>
              <ul className="list-disc ml-6 mt-2">
                {(p.outcomes||[]).map((r,i)=>(<li key={i}>{r}</li>))}
              </ul>
            </div>
          </div>

          <div className="mt-6 grid md:grid-cols-3 gap-6">
            <div>
              <div className="text-sm opacity-70">Role</div>
              <div className="font-medium">{p.role||'—'}</div>
            </div>
            <div>
              <div className="text-sm opacity-70">Duration</div>
              <div className="font-medium">{p.duration||'—'}</div>
            </div>
            <div>
              <div className="text-sm opacity-70">Team Size</div>
              <div className="font-medium">{p.teamSize||'—'}</div>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap gap-2">
            {(p.tech || []).map(t => (
              <span key={t} className="text-sm px-3 py-1 rounded-full border border-zinc-300 dark:border-zinc-700">{t}</span>
            ))}
          </div>

          <div className="mt-6">
            <h2 className="text-lg font-semibold">Proof / Evidence</h2>
            <div className="mt-2 grid md:grid-cols-2 gap-3">
              {(p.proofs||[]).map((pr, i) => (
                <div key={i} className="rounded-xl border border-zinc-200 dark:border-zinc-800 p-3">
                  <div className="text-sm font-medium">{pr.label}</div>
                  {pr.type === 'link' ? (
                    <a className="text-sky-600 underline break-all" href={pr.url} target="_blank" rel="noreferrer">{pr.url}</a>
                  ) : (
                    <a className="block" href={(pr.url?.startsWith('http') ? pr.url : `${API_URL}${pr.url}`)} target="_blank" rel="noreferrer">
                      <img src={(pr.url?.startsWith('http') ? pr.url : `${API_URL}${pr.url}`)} alt={pr.label} className="mt-2 rounded-lg max-h-48 object-cover"/>
                    </a>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className="mt-6 flex gap-3">
            {p.liveUrl && <a href={p.liveUrl} target="_blank" rel="noreferrer" className="btn btn-outline">Live Demo</a>}
            {p.sourceUrl && <a href={p.sourceUrl} target="_blank" rel="noreferrer" className="btn btn-outline">Source</a>}
          </div>
        </div>
      </div>

      <aside className="card h-fit">
        <h2 className="text-lg font-semibold">Candidate</h2>
        <div className="mt-2">{p.candName || '—'}</div>
        <div className="opacity-70 text-sm">{p.candLocation || ''}</div>
        {/* Candidate email and resume are hidden by default for privacy. Profiles and resumes
            become available only when a connection is accepted or after applying to a job. */}
        {/* <div className="opacity-70 text-sm break-all">{p.candEmail || ''}</div> */}

        {/* <div className="flex gap-3 mt-4">
          {p.candId && <Link to={`/candidates/${p.candId}`} className="btn btn-outline">View Profile</Link>}
          {resumeHref && <a href={resumeHref} target="_blank" rel="noreferrer" className="btn btn-outline">View Resume</a>}
        </div> */}
      </aside>
    </div>
  )
}
