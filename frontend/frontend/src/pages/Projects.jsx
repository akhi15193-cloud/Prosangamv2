import { useEffect, useMemo, useState } from 'react'
import { fetchProjects } from '../services/projects'
// Removed framer-motion to simplify dependencies.  Animations were removed.
import { Link } from 'react-router-dom'
import { listSavedSearches, createSavedSearch, deleteSavedSearch } from '../services/savedSearches'
import { useAuth } from '../store/auth'
import ProjectCard from '../components/ProjectCard'

export default function Projects(){
  const { user } = useAuth()
  const email = user?.email || ''
  const { role } = useAuth()
  const [q, setQ] = useState('')
  const [candidateName, setCandidateName] = useState('')
  const [category, setCategory] = useState('') // '', 'tech', 'non-tech'
  const [page, setPage] = useState(1)
  const [limit, setLimit] = useState(20)
  const [res, setRes] = useState({ items: [], total: 0, page: 1, limit: 20 })
  const [saved, setSaved] = useState([])
  const [saveName, setSaveName] = useState('')
  const [loading, setLoading] = useState(true)

  const params = useMemo(()=>({ q, candidateName, category, page, limit }), [q,candidateName,category,page,limit])

  const load = async () => {
    setLoading(true);
    const data = await fetchProjects(params);
    // If the service returns an array, wrap it in an object with defaults
    if (Array.isArray(data)) {
      setRes({ items: data, total: data.length, page, limit });
    } else if (data && typeof data === 'object') {
      setRes(data);
    } else {
      setRes({ items: [], total: 0, page: 1, limit });
    }
    setLoading(false);
  };

  useEffect(()=>{ load() }, [q, candidateName, category, page, limit])

  useEffect(()=>{ (async ()=>{ if(!email) return; const s = await listSavedSearches(email); setSaved(s) })() }, [email])

  return (
    // Container no longer uses motion.div; animations have been removed.
    <div className="container py-10">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl md:text-3xl font-bold">Project Search</h1>
        {role==='recruiter' ? <span className="text-sm opacity-70">Recruiter view</span> : <span className="text-sm opacity-70">Read-only</span>}
      </div>

      {/* Candidate Add Project button */}
      {role === 'candidate' && (
        <div className="mt-4">
          <Link to="/upload" className="btn btn-primary">Add New Project</Link>
        </div>
      )}

      <div className="mt-4 grid md:grid-cols-5 gap-3">
        <input
          value={q}
          onChange={(e) => {
            setPage(1)
            setQ(e.target.value)
          }}
          placeholder="Search title, description, tech, domain or functional area…"
          className="rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-4 py-2"
        />
        <input value={candidateName} onChange={e=>{setPage(1); setCandidateName(e.target.value)}} placeholder="Candidate name" className="rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-4 py-2"/>
        <select value={category} onChange={e=>{setPage(1); setCategory(e.target.value)}} className="rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-4 py-2">
          <option value="">All categories</option>
          <option value="tech">Tech</option>
          <option value="non-tech">Non-Tech</option>
        </select>
        <select value={limit} onChange={e=>{setPage(1); setLimit(parseInt(e.target.value))}} className="rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-4 py-2">
          <option value="10">10</option>
          <option value="20">20</option>
          <option value="50">50</option>
        </select>
        <button onClick={()=>{setPage(1); load()}} className="btn btn-outline">Search</button>
      </div>

      <div className="mt-6">
        {/* Saved Searches */}
        <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 p-4 mb-6">
          <div className="flex items-center justify-between">
            <div className="font-semibold">Saved Searches</div>
            <div className="flex gap-2">
              <input value={saveName} onChange={e=>setSaveName(e.target.value)} placeholder="Name this search" className="rounded-xl border px-3 py-1"/>
              <button className="btn btn-outline" onClick={async()=>{ if(!email || !saveName) return; await createSavedSearch({ ownerEmail: email, name: saveName, params }); const s = await listSavedSearches(email); setSaved(s); setSaveName('') }}>Save current</button>
            </div>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            {saved.map(ss => (
              <div key={ss.id} className="rounded-xl border px-3 py-2 text-sm flex items-center gap-2">
                <button onClick={()=>{ const p=ss.params||{}; setQ(p.q||''); setCandidateName(p.candidateName||''); setCategory(p.category||''); setLimit(p.limit||20); setPage(1) }} className="underline">{ss.name}</button>
                <button className="opacity-60 hover:opacity-100" onClick={async()=>{ await deleteSavedSearch(ss.id); const s = await listSavedSearches(email); setSaved(s) }}>✕</button>
              </div>
            ))}
          </div>
        </div>
        {loading ? <div>Loading…</div> : (
          <>
            <div className="text-sm opacity-70 mb-3">Showing {res.items.length} of {res.total}</div>
            <div className="grid md:grid-cols-2 gap-6">
              {res.items.map(p => (
                <div key={p.id}>
                  <ProjectCard p={p}/>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-center gap-3 mt-6">
              <button disabled={page<=1} onClick={()=>setPage(p=>p-1)} className="btn btn-outline">Prev</button>
              <span className="text-sm opacity-70">Page {res.page}</span>
              <button disabled={(res.page*res.limit)>=res.total} onClick={()=>setPage(p=>p+1)} className="btn btn-outline">Next</button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}