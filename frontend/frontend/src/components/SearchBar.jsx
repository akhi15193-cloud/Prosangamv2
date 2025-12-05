export default function SearchBar({ q, setQ, onSearch }){
  return (
    <div className="flex gap-3">
      <input
        value={q} onChange={e=>setQ(e.target.value)}
        placeholder="Search roles, company, skills..."
        className="flex-1 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-4 py-2 outline-none focus:ring-2 focus:ring-sky-500"
      />
      <button onClick={onSearch} className="btn btn-primary">Search</button>
    </div>
  )
}
