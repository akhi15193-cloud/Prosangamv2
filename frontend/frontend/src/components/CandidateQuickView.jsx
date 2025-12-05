export default function CandidateQuickView({ candidate, onClose }){
  if (!candidate) return null
  const c = candidate
  return (
    <div
      className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center animate-fade"
      onClick={onClose}
    >
      <div
        className="bg-white dark:bg-zinc-900 rounded-2xl shadow-2xl w-[92vw] max-w-3xl p-6 animate-slideUp"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold">{c.name}</h2>
            <p className="opacity-80">{c.headline}</p>
            <p className="opacity-70 text-sm">{c.location}</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {(c.skills||[]).map(s => <span key={s} className="px-2 py-0.5 text-xs rounded-full bg-zinc-100 dark:bg-zinc-800 border">{s}</span>)}
            </div>
          </div>
          <div className="flex gap-2">
            {/* Resume is intentionally hidden in the quick view for privacy. Candidates can view each other’s resumes only after accepting a connection or through job applications. */}
            <button className="btn" onClick={onClose}>Close</button>
          </div>
        </div>

        {c.summary && <div className="mt-4"><h3 className="font-semibold">Summary</h3><p className="mt-1 text-sm opacity-90">{c.summary}</p></div>}

        <div className="mt-4">
          <h3 className="font-semibold">Projects</h3>
          <div className="mt-2 grid gap-3">
            {(c.projects||[]).map(p => (
              <div key={p.id} className="border rounded-xl p-3">
                <p className="font-semibold">{p.title}</p>
                <p className="text-sm opacity-80">{p.description}</p>
                <div className="mt-1 flex gap-2 flex-wrap">
                  {(p.tech||[]).map(t=> <span key={t} className="px-2 py-0.5 text-xs rounded-full bg-zinc-100 dark:bg-zinc-800 border">{t}</span>)}
                </div>
                <div className="mt-2 flex gap-3">
                  {p.liveUrl && <a href={p.liveUrl} className="underline text-sm" target="_blank" rel="noreferrer">Live Demo</a>}
                  {p.sourceUrl && <a href={p.sourceUrl} className="underline text-sm" target="_blank" rel="noreferrer">Source</a>}
                </div>
              </div>
            ))}
            {!(c.projects||[]).length && <p className="opacity-70 text-sm">No projects yet.</p>}
          </div>
        </div>
      </div>
    </div>
  )
}
