import { useEffect, useState } from 'react';
import { useAuth } from '../store/auth';
import { fetchCandidates } from '../services/candidates';
import api from '../services/api';
import { Link } from 'react-router-dom';

/**
 * CandidateJobs
 *
 * Shows a list of job applications submitted by the logged-in candidate along
 * with their current status. Only accessible to candidate users.
 */
export default function CandidateJobs() {
  const { user, role } = useAuth();
  const [apps, setApps] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    async function load() {
      // Only fetch if logged in candidate
      if (!user || role !== 'candidate') {
        setLoading(false);
        return;
      }
      try {
        // Resolve candidate ID from email
        const list = await fetchCandidates({ q: user.email });
        const me = (Array.isArray(list) ? list : []).find(
          (c) => (c.email || '').toLowerCase() === (user.email || '').toLowerCase(),
        );
        if (!me) {
          setApps([]);
          setLoading(false);
          return;
        }
        // Fetch candidate's applications via canonical axios client
        const res = await api.get(`/candidates/${me.id}/applications`);
        const data = res?.data ?? [];
        setApps(Array.isArray(data) ? data : []);
      } catch (err) {
        console.error('Failed to load candidate applications', err);
        setError('Unable to load your applications');
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [user, role]);

  // Access control: only candidates
  if (role !== 'candidate') {
    return (
      <div className="container py-10">
        <h1 className="text-xl font-bold">403 — Not allowed</h1>
        <p className="mt-2">This page is only for candidates.</p>
      </div>
    );
  }

  if (loading) {
    // Show skeleton table while loading candidate applications
    return (
      <div className="container py-10">
        <div className="overflow-x-auto">
          <table className="min-w-full text-sm border">
            <thead className="bg-gray-100">
              <tr>
                {['Job', 'Company', 'Status', 'Applied', 'Actions'].map((h) => (
                  <th key={h} className="px-2 py-1 text-left skeleton"></th>
                ))}
              </tr>
            </thead>
            <tbody>
              {Array.from({ length: 5 }).map((_, i) => (
                <tr key={i} className="odd:bg-white even:bg-gray-50">
                  {Array.from({ length: 5 }).map((_, j) => (
                    <td key={j} className="px-2 py-1">
                      <div className="skeleton h-4 w-full"></div>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="container py-10">
        <p className="text-red-600">{error}</p>
      </div>
    );
  }

  return (
    <div className="container py-10 space-y-6">
      <div>
        <h1 className="text-2xl md:text-3xl font-bold">My Job Applications</h1>
        <p className="mt-1 text-sm opacity-70">
          Track the jobs you’ve applied for and their current status.
        </p>
      </div>
      {apps.length === 0 ? (
        <p className="opacity-70 text-sm">You have not applied to any jobs yet.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="min-w-full text-sm border">
            <thead className="bg-gray-100">
              <tr>
                <th className="px-2 py-1 text-left">Job</th>
                <th className="px-2 py-1 text-left">Company</th>
                <th className="px-2 py-1 text-left">Status</th>
                <th className="px-2 py-1 text-left">Applied</th>
                <th className="px-2 py-1 text-left">Actions</th>
              </tr>
            </thead>
            <tbody>
              {apps.map((a, idx) => (
                <tr key={idx} className="odd:bg-white even:bg-gray-50">
                  <td className="px-2 py-1">{a.jobTitle || '-'}</td>
                  <td className="px-2 py-1">{a.jobCompany || '-'}</td>
                  <td className="px-2 py-1">{a.status || '-'}</td>
                  <td className="px-2 py-1">
                    {a.appliedAt ? new Date(a.appliedAt).toLocaleDateString() : '-'}
                  </td>
                  <td className="px-2 py-1">
                    {a.jobId && (
                      <Link
                        to={`/jobs/${a.jobId}`}
                        className="text-xs underline"
                      >
                        View job
                      </Link>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}