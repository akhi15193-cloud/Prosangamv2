import { useMemo, useState } from 'react';

export default function SearchableMultiSelect({ options=[], value=[], onChange, placeholder='Select…', allowCustom=true }) {
  const [q, setQ] = useState('');
  const filtered = useMemo(
    () => options.filter(o => o.toLowerCase().includes(q.toLowerCase()) && !value.includes(o)),
    [options, q, value]
  );

  const add = (tag) => {
    if (!value.includes(tag)) onChange([...value, tag]);
    setQ('');
  };
  const remove = (tag) => onChange(value.filter(v => v !== tag));

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        {value.map(v => (
          <span key={v} className="px-2 py-1 rounded-full bg-gray-200 text-sm">
            {v}<button className="ml-2" onClick={()=>remove(v)}>×</button>
          </span>
        ))}
      </div>
      <input
        className="w-full border rounded px-3 py-2"
        placeholder={placeholder}
        value={q}
        onChange={e=>setQ(e.target.value)}
        onKeyDown={e=>{
          if (e.key==='Enter' && q.trim()) {
            if (allowCustom || options.includes(e.target.value.trim())) add(e.target.value.trim());
          }
        }}
      />
      {q && (
        <div className="border rounded max-h-40 overflow-auto">
          {filtered.length ? filtered.map(opt=>(
            <div key={opt} className="px-3 py-2 hover:bg-gray-50 cursor-pointer" onClick={()=>add(opt)}>{opt}</div>
          )) : <div className="px-3 py-2 text-gray-500">No matches</div>}
        </div>
      )}
    </div>
  );
}
