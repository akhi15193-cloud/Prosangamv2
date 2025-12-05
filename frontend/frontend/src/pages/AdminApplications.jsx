
import React, { useEffect, useState } from 'react';
import api from '../services/api';

export default function AdminApplications() {
  const [apps, setApps] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    (async () => {
      try {
        const res = await api.get('/admin/applications');
        setApps(res.data.applications || []);
      } catch (e) {
        setError('Failed to load applications');
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  if (loading) return <div className="container py-8">Loading applications…</div>;
  if (error) return <div className="container py-8 text-red-600">{error}</div>;

  return (
    <div className="container py-8">
      <h2 className="text-2xl font-semibold mb-4">Applications</h2>
      <div className="overflow-x-auto rounded-xl border">
        <table className="min-w-full">
          <thead><tr className="bg-gray-50">
            <th className="p-3 text-left">Candidate</th>
            <th className="p-3 text-left">Job</th>
            <th className="p-3 text-left">Status</th>
            <th className="p-3 text-left">Created</th>
          </tr></thead>
          <tbody>
            {apps.map((a, i) => (
              <tr key={i} className="border-t">
                <td className="p-3">{a.candidateEmail || '-'}</td>
                <td className="p-3">{a.jobTitle || '-'}</td>
                <td className="p-3">{a.status || '-'}</td>
                <td className="p-3">{a.createdAt ? new Date(a.createdAt).toLocaleString() : '-'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
