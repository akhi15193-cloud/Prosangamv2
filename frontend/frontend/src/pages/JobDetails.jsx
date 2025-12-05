import { notifySuccess, notifyError, notifyInfo } from '../utils/notify';
import { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import api from '../services/api';
import { useAuth } from '../store/auth';
import { fetchCandidates } from '../services/candidates';
import { applyJob, getJobApplications, updateApplicationStatus } from '../services/jobs';

/**
 * JobDetails
 *
 * Displays full information about a job posting. Candidates can apply to the job
 * (and see a status if already applied). Recruiters who own the job can see
 * all candidate applications and update their status (Applied, Shortlisted,
 * Rejected, Selected). Non-owners simply see the job details.
 */
export default function JobDetails() {
  const { id } = useParams();
  const { user, role, token } = useAuth();
  const [job, setJob] = useState(null);
  const [applications, setApplications] = useState([]);
  const [loadingApps, setLoadingApps] = useState(false);
  const [applied, setApplied] = useState(false);
  const [checkingApplied, setCheckingApplied] = useState(false);

  // Load the job details when component mounts or id changes
  useEffect(() => {
    api
      .get(`/jobs/${id}`)
      .then(({ data }) => setJob(data))
      .catch(() => setJob(null));
  }, [id]);

  // Load applications for recruiters or check if candidate already applied
  useEffect(() => {
    if (!job || !user) return;
    // Recruiter: fetch applications if they own the job
    const loadApps = async () => {
      setLoadingApps(true);
      try {
        const list = await getJobApplications(job.id, token);
        setApplications(Array.isArray(list) ? list : []);
      } catch (err) {
        console.error('Failed to load applications', err);
        setApplications([]);
      } finally {
        setLoadingApps(false);
      }
    };
    // Candidate: check if already applied
    const checkApplied = async () => {
      setCheckingApplied(true);
      try {
        const meEmail = user.email || '';
        const candidates = await fetchCandidates({ q: meEmail });
        const me = (Array.isArray(candidates) ? candidates : []).find(
          (c) => (c.email || '').toLowerCase() === meEmail.toLowerCase(),
        );
        if (!me) {
          setApplied(false);
        } else {
          const list = await getJobApplications(job.id, token);
          setApplied(list.some((a) => a.id === me.id));
        }
      } catch (err) {
        console.error('Failed to check applied status', err);
        setApplied(false);
      } finally {
        setCheckingApplied(false);
      }
    };
    if (role === 'recruiter' && job.ownerEmail && user.email && job.ownerEmail.toLowerCase() === user.email.toLowerCase()) {
      loadApps();
    } else if (role === 'candidate') {
      checkApplied();
    }
  }, [job, user, role]);

  // Candidate apply handler
  const handleApply = async () => {
    try {
      const meEmail = user?.email || '';
      const candidates = await fetchCandidates({ q: meEmail });
      const me = (Array.isArray(candidates) ? candidates : []).find(
        (c) => (c.email || '').toLowerCase() === meEmail.toLowerCase(),
      );
      if (!me) {
        notifyInfo('Please complete your candidate profile before applying.');
        return;
      }
      // Pass candidateId as part of the payload and include the auth token.  The
      // applyJob service expects (jobId, payload, token).  Without the token
      // the service will throw an error (Auth token required).  payload
      // should include either candidateId or candidateEmail for the backend.
      await applyJob(job.id, { candidateId: me.id }, token);
      setApplied(true);
      notifyInfo('Applied successfully!');
    } catch (err) {
      console.error('Failed to apply', err);
      notifyInfo('Failed to apply for this job');
    }
  };

  // Recruiter status update handler
  const onStatusChange = async (candidateId, status) => {
    try {
      await updateApplicationStatus(job.id, candidateId, status);
      setApplications((prev) =>
        prev.map((a) => (a.id === candidateId ? { ...a, status } : a)),
      );
    } catch (err) {
      console.error('Failed to update application status', err);
      notifyInfo('Could not update status');
    }
  };

  if (!job) return (
    <div className="container py-10">
      <p>Job not found.</p>
    </div>
  );

  // Determine if current recruiter owns this job
  const isOwner =
    role === 'recruiter' &&
    job.ownerEmail &&
    user?.email &&
    job.ownerEmail.toLowerCase() === user.email.toLowerCase();

  return (
    <div className="container py-10">
      <Link to="/jobs" className="underline">
        ← Back to jobs
      </Link>
      <div className="card mt-4">
        <h1 className="text-2xl font-bold">{job.title}</h1>
        <p className="opacity-80 flex flex-wrap gap-2 items-center">
          <span>{job.company}</span>
          <span>•</span>
          <span>{job.location}</span>
          {/* Link to recruiter profile if ownerEmail is available */}
          {job.ownerEmail && (
            <>
              <span>•</span>
              <Link
                to={`/recruiters/${encodeURIComponent(job.ownerEmail)}`}
                className="underline text-sm"
              >
                View recruiter
              </Link>
            </>
          )}
        </p>
        <div className="mt-2 flex flex-wrap gap-2">
          {(job.tags || []).map((t) => (
            <span
              key={t}
              className="text-xs px-2 py-1 rounded-full border border-zinc-300 dark:border-zinc-700"
            >
              {t}
            </span>
          ))}
          {/* Display skills */}
          {(job.skills || []).map((s) => (
            <span
              key={s}
              className="text-xs px-2 py-1 rounded-full border border-emerald-500/50"
            >
              {s}
            </span>
          ))}
        </div>
        <div className="mt-3 grid gap-2 text-sm">
          {job.experience && (
            <p>
              <strong>Experience:</strong> {job.experience}
            </p>
          )}
          {job.domain && (
            <p>
              <strong>Domain:</strong> {job.domain}
            </p>
          )}
          {job.functionalArea && (
            <p>
              <strong>Functional Area:</strong> {job.functionalArea}
            </p>
          )}
        </div>
        <p className="mt-4 whitespace-pre-wrap">{job.description}</p>
        <p className="mt-4">
          <strong>Salary:</strong>{' '}
          {job.salaryMin !== undefined && job.salaryMax !== undefined
            ? `${job.salaryMin} – ${job.salaryMax} L`
            : job.salary || '—'}
        </p>
        {/* Display about company section if provided */}
        {job.aboutCompany && (
          <p className="mt-4 whitespace-pre-wrap">
            <strong>About Company:</strong>{' '}
            {job.aboutCompany}
          </p>
        )}
        <p className="text-xs opacity-70">Posted {job.postedAt}</p>
      </div>

      {/* Candidate apply or status message */}
      {role === 'candidate' && !isOwner && (
        <div className="mt-4">
          {checkingApplied ? (
            <p>Checking application status…</p>
          ) : applied ? (
            <p className="font-medium">You have already applied for this job.</p>
          ) : (
            <button className="btn btn-primary" onClick={handleApply}>
              Apply
            </button>
          )}
        </div>
      )}

      {/* Recruiter section: list of applications with actions */}
      {role === 'recruiter' && isOwner && (
        <div className="mt-8">
          <h2 className="text-xl font-semibold mb-2">Applications</h2>
          {loadingApps ? (
            <p>Loading applications…</p>
          ) : applications.length ? (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left border-b">
                    <th className="py-2 pr-4">Candidate</th>
                    <th className="py-2 pr-4">Email</th>
                    <th className="py-2 pr-4">Location</th>
                    <th className="py-2 pr-4">Headline</th>
                    <th className="py-2 pr-4">Status</th>
                    <th className="py-2 pr-4">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {applications.map((app) => (
                    <tr key={app.id} className="border-b align-top">
                      <td className="py-2 pr-4">
                        <div className="font-medium">{app.name}</div>
                        <Link
                          to={`/candidates/${app.id}`}
                          className="underline text-xs"
                        >
                          View profile
                        </Link>
                      </td>
                      <td className="py-2 pr-4">{app.email}</td>
                      <td className="py-2 pr-4">{app.location || '-'}</td>
                      <td className="py-2 pr-4">{app.headline || '-'}</td>
                      <td className="py-2 pr-4">
                        <select
                          className="border rounded px-2 py-1"
                          value={app.status || 'Applied'}
                          onChange={(e) => onStatusChange(app.id, e.target.value)}
                        >
                          <option value="Applied">Applied</option>
                          <option value="Shortlisted">Shortlisted</option>
                          <option value="Rejected">Rejected</option>
                          <option value="Selected">Selected</option>
                        </select>
                      </td>
                      <td className="py-2 pr-4">
                        <div className="flex flex-wrap gap-2">
                          <button
                            className="btn btn-xs"
                            onClick={() => onStatusChange(app.id, 'Shortlisted')}
                          >
                            Shortlist
                          </button>
                          <button
                            className="btn btn-xs"
                            onClick={() => onStatusChange(app.id, 'Rejected')}
                          >
                            Reject
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="opacity-70 text-sm">No applications yet.</p>
          )}
        </div>
      )}
    </div>
  );
}