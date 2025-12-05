
import React from 'react';

export default function JobQuickView({ job, onClose }){
  if (!job) return null;
  const j = job;
  return (
    <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center" onClick={onClose}>
      <div className="bg-white rounded-2xl shadow-xl w-[92vw] max-w-3xl p-6" onClick={(e)=>e.stopPropagation()}>
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-xl font-semibold">{j.title || 'Untitled job'}</h2>
            <p className="text-sm text-gray-500">{j.company || '-'} • {j.location || '-'}</p>
          </div>
          <button className="px-3 py-1 rounded-md border" onClick={onClose}>Close</button>
        </div>
        <div className="mt-4 space-y-3 text-sm leading-6">
          <div><span className="font-medium">Type:</span> {j.type || '-'}</div>
          <div><span className="font-medium">Salary:</span> {j.salary || j.ctc || '-'}</div>
          <div><span className="font-medium">Skills:</span> {(j.skills || []).join(', ') || '-'}</div>
          <div><span className="font-medium">Posted:</span> {j.createdAt ? new Date(j.createdAt).toLocaleString() : '-'}</div>
          {j.description && (
            <div>
              <div className="font-medium mb-1">Description</div>
              <p className="whitespace-pre-wrap">{j.description}</p>
            </div>
          )}
        </div>
        <div className="mt-6 flex gap-3">
          { (j._id || j.id) && (
            <a className="btn btn-primary px-4 py-2 rounded-md border" href={`/jobs/${j._id || j.id}`}>
              Open Job Page
            </a>
          )}
          { j.recruiterEmail && (
            <a className="px-4 py-2 rounded-md border" href={`/admin/recruiters/${encodeURIComponent(j.recruiterEmail)}`}>
              View Recruiter
            </a>
          )}
        </div>
      </div>
    </div>
  );
}
