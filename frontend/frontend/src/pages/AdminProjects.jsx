
import React, { useEffect, useState } from 'react';
import api from '../services/api';

export default function AdminProjects() {
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    (async () => {
      try {
        const res = await api.get('/admin/projects');
        setProjects(res.data.projects || []);
      } catch (e) {
        setError('Failed to load projects');
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  if (loading) return <div className="container py-8">Loading projects…</div>;
  if (error) return <div className="container py-8 text-red-600">{error}</div>;

  return (
    <div className="container py-8">
      <h2 className="text-2xl font-semibold mb-4">Projects</h2>
      <div className="overflow-x-auto rounded-xl border">
        <table className="min-w-full">
          <thead><tr className="bg-gray-50">
            <th className="p-3 text-left">Name</th>
            <th className="p-3 text-left">Owner</th>
            <th className="p-3 text-left">Tags</th>
            <th className="p-3 text-left">Created</th>
          </tr></thead>
          <tbody>
            {projects.map((p, i) => (
              <tr key={i} className="border-t hover:bg-gray-50 cursor-pointer" onClick={()=>window.location.href=`/projects/${p._id || p.id}`}>
                <td className="p-3">{p.name || '-'}</td>
                <td className="p-3">{p.owner || '-'}</td>
                <td className="p-3">{(p.tags || []).join(', ')}</td>
                <td className="p-3">{p.createdAt ? new Date(p.createdAt).toLocaleString() : '-'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
