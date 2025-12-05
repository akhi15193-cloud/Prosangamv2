import React, { useEffect, useState, useMemo } from "react";
import api from "../services/api";
import Pagination from "../components/Pagination.jsx";
import { useAuth } from "../store/auth";

const isComplete = (j) => Boolean(String(j?.title||'').trim() && String(j?.company||'').trim());

const JobCard = ({ job }) => {
  // Show a status badge for recruiters to indicate if their job is approved or pending.
  const { role } = useAuth();
  const isRecruiter = role === 'recruiter';
  const skills = Array.isArray(job.skills) ? job.skills.slice(0, 4) : [];
  const createdAt = job.createdAt ? new Date(job.createdAt) : null;
  const days = createdAt ? Math.floor((Date.now() - createdAt.getTime()) / 86400000) : null;
  // Determine status label and style only for recruiter view
  const statusLabel = job.approved ? 'Approved' : 'Pending approval';
  const statusClass = job.approved
    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
    : 'bg-amber-50 text-amber-700 border border-amber-200';
  return (
    <div className="rounded-2xl border p-4 hover:shadow-sm transition">
      <div className="flex items-start justify-between">
        <div>
          <a
            href={`/jobs/${job.id || job._id}`}
            className="text-lg font-semibold hover:underline"
          >
            {job.title}
          </a>
          {/* Only show status pill when recruiter is logged in */}
          {isRecruiter && (
            <span
              className={`inline-flex items-center px-2 py-0.5 mt-1 text-xs font-medium rounded-full ${statusClass}`}
            >
              {statusLabel}
            </span>
          )}
          <div className="text-sm text-gray-600">
            {job.company} • {job.location || 'Remote'}
          </div>
        </div>
        {job.featured ? (
          <span className="text-xs px-2 py-1 rounded-full bg-yellow-100">Featured</span>
        ) : null}
      </div>
      {job.description ? (
        <p className="mt-2 text-sm text-gray-700 line-clamp-2">{job.description}</p>
      ) : null}
      <div className="mt-3 flex flex-wrap gap-2">
        {skills.map((s) => (
          <span key={s} className="text-xs px-2 py-1 rounded-full bg-gray-100">
            {s}
          </span>
        ))}
        {job.salaryMin || job.salaryMax ? (
          <span className="text-xs px-2 py-1 rounded-full bg-green-50">
            ₹{job.salaryMin || 0}
            {job.salaryMax ? `–${job.salaryMax}` : ''}
          </span>
        ) : null}
      </div>
      <div className="mt-3 flex items-center justify-between text-xs text-gray-500">
        <span>
          {days != null ? (days === 0 ? 'Posted today' : `Posted ${days}d ago`) : ''}
        </span>
        <a
          href={`/jobs/${job.id || job._id}`}
          className="text-blue-600 hover:underline"
        >
          View
        </a>
      </div>
    </div>
  );
};

const Skeleton = () => (
  <div className="rounded-2xl border p-4 animate-pulse">
    <div className="h-5 w-2/3 bg-gray-200 rounded" />
    <div className="h-4 w-1/3 bg-gray-200 rounded mt-2" />
    <div className="h-3 w-full bg-gray-200 rounded mt-4" />
    <div className="h-3 w-5/6 bg-gray-200 rounded mt-2" />
    <div className="flex gap-2 mt-4">
      <div className="h-5 w-16 bg-gray-200 rounded-full" />
      <div className="h-5 w-20 bg-gray-200 rounded-full" />
      <div className="h-5 w-14 bg-gray-200 rounded-full" />
    </div>
  </div>
);

export default function Jobs() {
  const { user, role } = useAuth();
  const [jobs, setJobs] = useState([]);
  const [page, setPage] = useState(1);
  const PAGE_SIZE = 20;
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadJobs = async () => {
    setLoading(true);
    setError("");
    try {
      // If a recruiter is logged in, only show their own jobs.
      // Otherwise (candidates/guests), show all public jobs.
      const isRecruiter = role === 'recruiter';
      const ownerEmail = isRecruiter && user?.email ? String(user.email).trim() : null;

      const res = await api.get(
        "jobs",
        ownerEmail ? { params: { ownerEmail } } : undefined
      ); // hits /jobs via baseURL

      const list = Array.isArray(res?.data)
        ? res.data
        : Array.isArray(res?.data?.jobs)
        ? res.data.jobs
        : [];
      const complete = list.filter(isComplete);
      const sorted = complete.sort(
        (a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0)
      );
      setJobs(sorted);
    } catch (e) {
      console.error("Failed to load jobs", e);
      setError("Failed to load jobs.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadJobs(); }, []);
  useEffect(() => {
    setPage(1);
  }, [jobs]);

  
  const paginatedJobs = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE;
    return jobs.slice(start, start + PAGE_SIZE);
  }, [jobs, page]);


  if (loading) {
    return (
      <div className="max-w-5xl mx-auto p-4 grid gap-4 sm:grid-cols-2">
        {Array.from({length:6}).map((_,i) => <Skeleton key={i} />)}
      </div>
    );
  }

  if (error) {
    return <div className="max-w-5xl mx-auto p-4 text-red-600">{error}</div>;
  }

  if (!jobs.length) {
    return <div className="max-w-5xl mx-auto p-4 text-gray-600">No jobs available.</div>;
  }

  return (
    <div className="max-w-5xl mx-auto p-4">
      <div className="grid gap-4 sm:grid-cols-2">
        {paginatedJobs.map(j => <JobCard key={j.id || j._id} job={j} />)}
      </div>
      <Pagination
        page={page}
        pageSize={PAGE_SIZE}
        total={jobs.length}
        onPageChange={setPage}
      />
    </div>
  );
}
