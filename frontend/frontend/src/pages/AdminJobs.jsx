import React, { useEffect, useState } from 'react';
import api from '../services/api';
import JobQuickView from '../components/JobQuickView.jsx';

export default function AdminJobs() {
  const [jobs, setJobs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [selectedJob, setSelectedJob] = useState(null);

  useEffect(() => {
    (async () => {
      try {
        const res = await api.get('/admin/jobs');
        const data = res.data;
        setJobs(Array.isArray(data) ? data : data.jobs || []);
      } catch (e) {
        setError('Failed to load jobs');
      } finally {
        setLoading(false);
      }
    })();
  }, []);

    // Generic helper to update a job via admin patch
  const updateJob = async (jobId, payload) => {
    try {
      const res = await api.patch(`/admin/jobs/${jobId}`, payload);
      const updated = res.data?.job || null;
      setJobs((prev) =>
        prev.map((j) => {
          const id = j._id || j.id;
          if (String(id) === String(jobId)) {
            return { ...j, ...payload, ...(updated || {}) };
          }
          return j;
        })
      );
    } catch (e) {
      console.error('Failed to update job', e);
      alert('Failed to update job');
    }
  };

  // Approve a job
  const approveJob = async (jobId) => {
    await updateJob(jobId, { approved: true });
  };

  // Deactivate / Activate a job
  const deactivateJob = async (jobId) => {
    await updateJob(jobId, { isActive: false });
  };

  const activateJob = async (jobId) => {
    await updateJob(jobId, { isActive: true });
  };

  // Delete a job
  const deleteJob = async (jobId) => {
    if (!window.confirm('Are you sure you want to permanently delete this job?')) return;
    try {
      await api.delete(`/admin/jobs/${jobId}`);
      setJobs((prev) => prev.filter((j) => String(j._id || j.id) !== String(jobId)));
    } catch (e) {
      console.error('Failed to delete job', e);
      alert('Failed to delete job');
    }
  };
  if (loading) {
    return <div className="container py-8">Loading jobs…</div>;
  }
  if (error) {
    return <div className="container py-8 text-red-600">{error}</div>;
  }

  return (
    <div className="container py-8">
      <h1 className="text-2xl font-semibold mb-4">All Jobs</h1>
      <div className="overflow-auto rounded-lg border">
        <table className="min-w-full text-sm">
          <thead className="bg-gray-50">
            <tr>
              <th className="p-3 text-left">Title</th>
              <th className="p-3 text-left">Company</th>
              <th className="p-3 text-left">Location</th>
              <th className="p-3 text-left">Created</th>
              <th className="p-3 text-left">Status</th>
              <th className="p-3 text-left">Actions</th>
            </tr>
          </thead>
          <tbody>
            {jobs.map((j, i) => (
              <tr
                key={j._id || i}
                className="border-t hover:bg-gray-50 cursor-pointer"
                onClick={() => setSelectedJob(j)}
              >
                <td className="p-3">{j.title || '-'}</td>
                <td className="p-3">{j.company || '-'}</td>
                <td className="p-3">{j.location || '-'}</td>
                <td className="p-3">{j.createdAt ? new Date(j.createdAt).toLocaleString() : '-'}</td>
                <td className="p-3">
                  {j.isActive === false ? 'Deactivated' : j.approved ? 'Approved' : 'Pending'}
                </td>
                <td className="p-3 space-x-2">
                  {!j.approved && (
                    <button
                      className="px-2 py-1 rounded-md bg-green-600 text-white"
                      onClick={(e) => {
                        e.stopPropagation();
                        approveJob(j._id || j.id);
                      }}
                    >
                      Approve
                    </button>
                  )}
                  {j.isActive === false ? (
                    <button
                      className="px-2 py-1 rounded-md bg-blue-600 text-white"
                      onClick={(e) => {
                        e.stopPropagation();
                        activateJob(j._id || j.id);
                      }}
                    >
                      Activate
                    </button>
                  ) : (
                    <button
                      className="px-2 py-1 rounded-md bg-yellow-500 text-white"
                      onClick={(e) => {
                        e.stopPropagation();
                        deactivateJob(j._id || j.id);
                      }}
                    >
                      Deactivate
                    </button>
                  )}
                  <button
                    className="px-2 py-1 rounded-md bg-red-600 text-white"
                    onClick={(e) => {
                      e.stopPropagation();
                      deleteJob(j._id || j.id);
                    }}
                  >
                    Delete
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {selectedJob && (
        <JobQuickView job={selectedJob} onClose={() => setSelectedJob(null)} />
      )}
    </div>
  );
}
