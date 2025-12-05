import { notifySuccess, notifyError, notifyInfo } from '../utils/notify';
import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom';
import { useAuth } from '../store/auth'
import { fetchCandidates } from '../services/candidates';
import { exportCandidatesWithResumes } from '../utils/export';
import CandidateQuickView from '../components/CandidateQuickView';
import {
  getSavedSearches,
  saveSearch,
  deleteSavedSearch,
  getNotes,
  addNote,
  deleteNote,
} from '../services/recruiters';
import { getShortlist, addShortlist, removeShortlist } from '../services/shortlist';
import {
  getRecruiterJobs,
  featureJob,
  getJobApplications,
  updateApplicationStatus,
  deleteJob,
} from '../services/jobs';
import { fetchSubscriptions } from '../services/subscriptions';

export default function RecruiterDashboard(){
  const { user, role } = useAuth()
  if (role !== 'recruiter') {
    return <div className="container py-10"><h1 className="text-xl font-bold">403 — Not allowed</h1><p>This page is only for recruiters.</p></div>
  }
  const email = user?.email

  // search & data
  const [skills, setSkills] = useState('')
  const [location, setLocation] = useState('')
  const [minExp, setMinExp] = useState('')
  const [q, setQ] = useState('')
  const [results, setResults] = useState([])
  const [selected, setSelected] = useState(null)
  const [loading, setLoading] = useState(false)

  // saved stuff
  // For consistency with the newer shortlist API, we only store an array of candidate IDs
  // Shortlist details (status, candidate info) are managed via the dedicated
  // RecruiterShortlist page using services/shortlist.js. Here we only need to know
  // which candidate IDs are shortlisted to toggle buttons on the search results.
  const [shortlists, setShortlists] = useState([])
  const [savedSearches, setSavedSearches] = useState([])
  const [notes, setNotes] = useState([])

  // Recruiter jobs and applications
  const [jobs, setJobs] = useState([]);

  const handleToggleFeatured = async (job) => {
    try {
      const next = !job.featured;
      const updated = await featureJob(job.id || job._id, next, token);
      setJobs((prev) => prev.map((j) => (j.id === updated.id ? updated : j)));
    } catch (e) {
      console.error('Toggle featured failed', e);
      alert(e?.response?.data?.message || e.message || 'Failed to update featured');
    }
  };
  const [loadingJobs, setLoadingJobs] = useState(false);

  // Subscription and credit state.  Recruiter plans include posting limits on
  // the number of active job listings.  We load the user's subscriptions to
  // determine their current plan and credit allowance.  Credits used
  // correspond to the number of jobs currently posted by the recruiter.
  const [subscriptions, setSubscriptions] = useState([]);
  const [creditInfo, setCreditInfo] = useState({ planName: 'Free', used: 0, limit: 10 });

  // Load shortlist IDs, saved searches and notes. The shortlist is fetched via
  // the newer shortlist API which returns an array of full candidate objects.
  const loadShortlist = async () => {
    if (!email) return;
    try {
      const items = await getShortlist(email);
      // Normalize to just an array of candidate IDs for quick lookup
      setShortlists(Array.isArray(items) ? items.map((c) => c.id) : []);
    } catch (err) {
      console.error('Failed to load shortlist', err);
      setShortlists([]);
    }
  };

  const loadMeta = async () => {
    // Load saved searches and notes concurrently
    const [ss, ns] = await Promise.all([
      getSavedSearches(email),
      getNotes(email)
    ]);
    setSavedSearches(Array.isArray(ss) ? ss : []);
    setNotes(Array.isArray(ns) ? ns : []);
    // Shortlist is loaded separately
    await loadShortlist();
    // Jobs are loaded separately
    await loadJobs();
  };

  const runSearch = async () => {
    setLoading(true)
    // Build search parameters for the public candidates API.  The backend
    // expects the singular `skill` key and uses `expMin` for minimum
    // experience filtering.  Avoid sending unknown query keys like
    // `skills` or `minExp` which will be ignored.  Perform minExp
    // filtering on the client side after results are loaded.
    const params = new URLSearchParams()
    if (q) params.set('q', q)
    if (skills) params.set('skill', skills)
    if (location) params.set('location', location)
    // Fetch candidates (array or { results: [] }).  Use fetchCandidates
    // helper which normalises the shape for us.
    const list = await fetchCandidates(Object.fromEntries(params.entries()))
    // Normalise to array and perform client‑side minimum experience
    // filtering.  Parse yearsExperience or experience as float and
    // compare to minExp if provided.
    let arr = Array.isArray(list) ? list : []
    if (minExp) {
      const minVal = parseFloat(minExp)
      if (!Number.isNaN(minVal)) {
        arr = arr.filter((c) => {
          const yrs = parseFloat(c.yearsExperience ?? c.experience ?? 0) || 0
          return yrs >= minVal
        })
      }
    }
    setResults(arr)
    setLoading(false)
  }

  useEffect(()=>{ if (email) loadMeta() }, [email])

  // Load subscriptions for the recruiter whenever their email changes.  Only
  // active subscriptions contribute to the credit calculation.  Failed
  // requests result in an empty subscriptions list.
  useEffect(() => {
    async function loadSubs() {
      if (!email) return;
      try {
        const mySubs = await fetchSubscriptions({ email });
        setSubscriptions(Array.isArray(mySubs) ? mySubs : []);
      } catch (err) {
        console.error('Failed to load recruiter subscriptions', err);
        setSubscriptions([]);
      }
    }
    loadSubs();
  }, [email]);

  // Compute credit usage (jobs posted) and limits whenever subscriptions or
  // recruiter jobs change.  Plans are mapped to numeric limits; unlimited
  // plans use Infinity.  The highest limit among active plans is selected.
  useEffect(() => {
    const now = new Date();
    const activeSubs = (subscriptions || []).filter((s) => {
      if (!s || typeof s !== 'object') return false;
      if (String(s.status || '').toLowerCase() !== 'active') return false;
      try {
        const start = s.startDate ? new Date(s.startDate) : null;
        const end = s.endDate ? new Date(s.endDate) : null;
        if (start && now < start) return false;
        if (end && now > end) return false;
      } catch (_) {}
      return true;
    });
    const planNames = activeSubs.map((s) => s.plan);
    const planMapping = {
      'Free': { limit: 10 },
      'Candidate Pro': { limit: Infinity },
      'Recruiter Basic': { limit: 10 },
      'Recruiter Unlimited': { limit: Infinity },
      'Pay‑Per‑Post': { limit: 1 },
      'Pay-Per-Post': { limit: 1 },
      'Featured Listing': { limit: 1 },
    };
    let selectedPlan = 'Free';
    let limit = 10;
    for (const name of planNames) {
      const entry = planMapping[name];
      if (entry) {
        if (entry.limit === Infinity) {
          selectedPlan = name;
          limit = Infinity;
          break;
        }
        if (entry.limit > limit) {
          selectedPlan = name;
          limit = entry.limit;
        }
      }
    }
    const used = Array.isArray(jobs) ? jobs.length : 0;
    setCreditInfo({ planName: selectedPlan, used, limit });
  }, [subscriptions, jobs]);

  const shortlistedSet = useMemo(() => new Set(Array.isArray(shortlists) ? shortlists : []), [shortlists])

  // Load recruiter jobs along with their applications
  const loadJobs = async () => {
    if (!email) return;
    setLoadingJobs(true);
    try {
      const list = await getRecruiterJobs(email);
      // For each job, fetch applications
      const withApps = await Promise.all(
        (Array.isArray(list) ? list : []).map(async (job) => {
          try {
            const apps = await getJobApplications(job.id);
            return { ...job, applications: Array.isArray(apps) ? apps : [] };
          } catch (err) {
            console.error('Failed to fetch job applications', err);
            return { ...job, applications: [] };
          }
        }),
      );
      setJobs(withApps);
    } catch (err) {
      console.error('Failed to load recruiter jobs', err);
      setJobs([]);
    } finally {
      setLoadingJobs(false);
    }
  };

  // Update application status for a specific job and candidate
  const handleStatusChange = async (jobId, candidateId, status) => {
    try {
      // Update the application status in the backend
      await updateApplicationStatus(jobId, candidateId, status);
      // Update local state so UI reflects the new status immediately
      setJobs((prev) =>
        prev.map((j) =>
          j.id === jobId
            ? {
                ...j,
                applications: j.applications.map((a) =>
                  a.id === candidateId ? { ...a, status } : a,
                ),
              }
            : j,
        ),
      );

      // Synchronize the global shortlist. When a candidate is marked as
      // "Shortlisted" for a particular job, we add them to the recruiter’s
      // shortlist. When they are moved to any other status (Applied,
      // Rejected or Selected), we remove them from the shortlist.
      if (status === 'Shortlisted') {
        // Only add if not already present; any errors are logged silently
        try {
          await addShortlist(email, candidateId);
        } catch (e) {
          console.error('Failed to add to shortlist', e);
        }
      } else {
        // Remove from shortlist if present
        try {
          await removeShortlist(email, candidateId);
        } catch (e) {
          // ignore if candidate wasn’t in shortlist
        }
      }
      // Reload shortlist IDs so the UI updates accordingly
      await loadShortlist();
    } catch (err) {
      console.error('Failed to update application status', err);
      notifyInfo('Could not update status');
    }
  };

  // Delete a job. Confirm with the recruiter before calling the API. On
  // success remove the job from local state so the UI updates immediately.
  const handleDeleteJob = async (jobId) => {
    if (!jobId) return;
    const ok = window.confirm('Are you sure you want to delete this job? This action cannot be undone.');
    if (!ok) return;
    try {
      await deleteJob(jobId);
      setJobs((prev) => (Array.isArray(prev) ? prev.filter((j) => j.id !== jobId) : []));
    } catch (err) {
      console.error('Failed to delete job', err);
      notifyInfo('Could not delete job');
    }
  };

  return (
    <div className="container py-10">
      {/* Header section now uses a flex layout to space the title/description and plan credits */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 mb-6">
        {/* Left: title and subtitle */}
        <div>
          <h1 className="text-2xl md:text-3xl font-bold">Recruiter Workspace</h1>
          <p className="mt-1 text-sm md:text-base opacity-80 max-w-prose">
            Discover top talent by exploring their projects first and resumes second.
          </p>
        </div>
        {/* Right: plan summary and credits */}
        <div className="flex-shrink-0 md:mt-0 mt-2 p-3 rounded-md bg-teal-50 border border-teal-200 text-teal-800 min-w-[200px] md:text-sm">
          <span className="font-semibold">Plan:</span> {creditInfo.planName || 'Free'} <span className="ml-2">—</span>
          <span className="ml-2">Jobs posted: {creditInfo.used}</span>
          <span className="ml-2">
            {creditInfo.limit === Infinity ? '/ Unlimited' : `/ ${creditInfo.limit}`}
          </span>
        </div>
      </div>

      {/* Removed legacy search results and inline candidate details grid to simplify the dashboard. */}


      {/* Results card. Hidden unless there are search results */}
      {Array.isArray(results) && results.length > 0 && (
        <div className="card mt-6">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold">Results</h2>
            <button
              className="btn btn-outline text-sm"
              onClick={() => {
                const rows = (Array.isArray(results) ? results : []).map((r) => [
                  r.name,
                  r.email,
                  (r.skills || []).join(', '),
                  r.location,
                  r.yearsExperience || '',
                ]);
                const csv = [
                  'Name,Email,Skills,Location,YearsExperience',
                  ...rows.map((r) => r.map((x) => `"${(x || '').toString().replace('"', '""')}"`).join(',')),
                ].join('\n');
                const blob = new Blob([csv], { type: 'text/csv' });
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = 'candidates.csv';
                a.click();
                URL.revokeObjectURL(url);
              }}
            >
              Export CSV
            </button>
          </div>
          <div className="mt-3 grid md:grid-cols-2 gap-4">
            {(Array.isArray(results) ? results : []).map((c) => (
              <div
                key={c.id}
                className="border rounded-xl p-4 cursor-pointer"
                onClick={() => setSelected(c)}
              >
                <div className="flex items-center justify-between">
                  <div>
                    <p className="font-semibold">{c.name}</p>
                    <p className="text-sm opacity-80">{c.headline || c.summary}</p>
                  </div>
                  <button
                    className={'btn btn-sm ' + (shortlistedSet.has(c.id) ? 'btn-outline' : 'btn-primary')}
                    onClick={async (e) => {
                      e.stopPropagation();
                      if (shortlistedSet.has(c.id)) {
                        await removeShortlist(email, c.id);
                      } else {
                        await addShortlist(email, c.id);
                      }
                      await loadShortlist();
                    }}
                  >
                    {shortlistedSet.has(c.id) ? 'Remove' : 'Shortlist'}
                  </button>
                </div>
                <p className="text-sm mt-2">
                  <b>Skills:</b> {(c.skills || []).join(', ') || '-'}
                </p>
                <p className="text-sm">
                  <b>Location:</b> {c.location || '-'}
                </p>
                <p className="text-sm">
                  <b>Exp:</b> {c.yearsExperience || '0'} yrs
                </p>
                <div className="mt-2 flex gap-2">
                  <a className="underline text-sm" href={`/candidates/${c.id}`}>
                    View profile
                  </a>
                  <button
                    className="text-sm underline"
                    onClick={async (e) => {
                      e.stopPropagation();
                      const text = prompt('Add a private note for this candidate:');
                      if (!text) return;
                      await addNote(email, { candidateId: c.id, text });
                      setNotes(await getNotes(email));
                    }}
                  >
                    Add note
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Shortlists & Saved Searches & Notes */}
      <div className="grid md:grid-cols-3 gap-6 mt-6">
        <div className="card">
          <h2 className="font-semibold">Shortlist</h2>
          <button className="btn btn-outline mt-2" onClick={async()=>{
            const all = await fetchCandidates({})
            const ids = Array.isArray(shortlists)? shortlists : []
            const list = all.filter(c => ids.includes(c.id))
            if (!list.length) return notifyInfo('No shortlisted candidates to export.')
            await exportCandidatesWithResumes(list)
          }}>Download All (CSV + Resumes)</button>
          <ul className="mt-3 space-y-2">
            {(
              Array.isArray(shortlists) ? shortlists : []
            ).map((id) => (
              <li key={id} className="flex items-center justify-between">
                <span className="text-sm">{id}</span>
                <button
                  className="text-sm underline"
                  onClick={async (e) => {
                    e.stopPropagation();
                    // Remove candidate from shortlist and reload IDs
                    await removeShortlist(email, id);
                    await loadShortlist();
                  }}
                >
                  Remove
                </button>
              </li>
            ))}
            {!shortlists.length && (
              <p className="opacity-70 text-sm">No shortlisted candidates yet.</p>
            )}
          </ul>
        </div>

        <div className="card">
          <h2 className="font-semibold">Saved Searches</h2>
          <ul className="mt-3 space-y-2">
            {(Array.isArray(savedSearches)?savedSearches:[]).map(s => (
              <li key={s.id} className="flex items-center justify-between">
                <button className="underline text-left" onClick={()=>{
                  const qv = s.query || {}
                  setQ(qv.q||''); setSkills(qv.skills||''); setLocation(qv.location||''); setMinExp(qv.minExp||''); setTimeout(runSearch, 0)
                }}>{s.name}</button>
                <button className="text-sm underline" onClick={async(e)=>{ e.stopPropagation();
                  await deleteSavedSearch(email, s.id)
                  setSavedSearches(await getSavedSearches(email))
                }}>Delete</button>
              </li>
            ))}
            {!savedSearches.length && <p className="opacity-70 text-sm">No saved searches yet.</p>}
          </ul>
        </div>

        <div className="card">
          <h2 className="font-semibold">Notes</h2>
          <ul className="mt-3 space-y-2">
            {(Array.isArray(notes)?notes:[]).map(n => (
              <li key={n.id} className="text-sm flex items-start justify-between gap-3">
                <span><b>{n.candidateId}</b>: {n.text}</span>
                <button className="text-sm underline" onClick={async(e)=>{ e.stopPropagation();
                  await deleteNote(email, n.id);
                  setNotes(await getNotes(email))
                }}>Delete</button>
              </li>
            ))}
            {!notes.length && <p className="opacity-70 text-sm">No notes yet.</p>}
          </ul>
        </div>
      </div>

      {/* My Jobs section */}
      <div className="card mt-6">
        <h2 className="font-semibold">My Jobs</h2>
        {loadingJobs ? (
          <p className="mt-3">Loading jobs…</p>
        ) : jobs.length ? (
          (jobs || []).map((job) => (
            <div key={job.id} className="mt-4">
              <div className="flex items-baseline justify-between">
                <div>
                  <h3 className="font-medium text-lg">{job.title}</h3>
                  <p className="text-sm opacity-80">{job.company} • {job.location}</p>
                  <p className="text-xs opacity-70">Posted {job.postedAt}</p>
                </div>
                <span className="text-sm opacity-80">
                  {job.applications.length} applicant{job.applications.length === 1 ? '' : 's'}
                </span>
                <div className="flex items-center gap-2 ml-4">
                  <Link
                    to={`/jobs/${job.id}/edit`}
                    className="btn btn-xs btn-outline"
                  >
                    Edit
                  </Link>
                  <button
                    onClick={() => handleDeleteJob(job.id)}
                    className="btn btn-xs btn-danger"
                  >
                    Delete
                  </button>
                </div>
              </div>
              {/* Applications list */}
              {job.applications.length ? (
                <div className="mt-3 overflow-x-auto">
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
                      {job.applications.map((app) => (
                        <tr key={app.id} className="border-b align-top">
                          <td className="py-2 pr-4">
                            <div className="font-medium">{app.name}</div>
                            <Link to={`/candidates/${app.id}`} className="underline text-xs">
                              View profile
                            </Link>
                          </td>
                          <td className="py-2 pr-4 break-all">{app.email}</td>
                          <td className="py-2 pr-4">{app.location}</td>
                          <td className="py-2 pr-4">{app.headline}</td>
                          <td className="py-2 pr-4">
                            <select
                              value={app.status || 'Applied'}
                              onChange={(e) => handleStatusChange(job.id, app.id, e.target.value)}
                              className="rounded-xl border px-2 py-1"
                            >
                              <option value="Applied">Applied</option>
                              <option value="Shortlisted">Shortlisted</option>
                              <option value="Rejected">Rejected</option>
                              <option value="Selected">Selected</option>
                            </select>
                          </td>
                          <td className="py-2 pr-4"></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="opacity-70 text-sm mt-2">No applications yet.</p>
              )}
            </div>
          ))
        ) : (
          <p className="mt-3">
            You have not posted any jobs yet.{' '}
            <Link to="/post" className="underline">
              Post a job
            </Link>{' '}
            to get started.
          </p>
        )}
      </div>
          
    </div>
  )
}
