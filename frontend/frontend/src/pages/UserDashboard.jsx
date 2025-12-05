import { friendlyMessage } from '../utils/errors';
import { sendConnection } from '../services/connections';
import { notifySuccess, notifyError, notifyInfo } from '../utils/notify';
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../store/auth'
import { fetchCandidates, upsertCandidate, updateCandidate } from '../services/candidates'
import { fetchSubscriptions } from '../services/subscriptions'
import { fetchProjects, deleteProject as deleteProj } from '../services/projects'
import { getSaved, unsaveJob } from '../services/saved'
import bgNetwork from '../assets/bg-network.png'
import SearchableMultiSelect from '../components/SearchableMultiSelect'
import SearchableSelect from '../components/SearchableSelect'
import { fetchSkills } from '../services/skills'
import { fetchLocations } from '../services/locations'

export default function UserDashboard() {
  const [connecting, setConnecting] = useState(false);
  const [connected, setConnected] = useState(false);
  const handleConnect = async (fromId, toId, note) => {
    try {
      setConnecting(true);
      const res = await sendConnection({ fromId, toId, note });
      if (res.ok) {
        setConnected(true);
        notifySuccess("Connection request sent");
      } else {
        const msg = friendlyMessage(res.status, res.message);
        if (res.status === 409) {
          setConnected(true);
          notifyInfo("Request already sent");
        } else if (res.status === 401) {
          notifyError("Please log in to continue");
        } else {
          notifyError(msg);
        }
      }
    } catch (e) {
      notifyError("Failed to send request");
    } finally {
      setConnecting(false);
    }
  };

  const { user, role } = useAuth();
  // Only candidates can edit a candidate profile. Show 403 for other roles.
  if (role !== 'candidate') {
    return (
      <div className="container py-10">
        <h1 className="text-xl font-bold">403 — Not allowed</h1>
        <p>This page is only for candidates.</p>
      </div>
    );
  }

  const email = user?.email || '';
  const [cand, setCand] = useState(null);
  const [saved, setSaved] = useState({ savedJobs: [], savedProjects: [] });
  // edit state holds the form fields for the profile. `skills` is an array of strings.
  const [edit, setEdit] = useState({
    name: '',
    headline: '',
    location: '',
    skills: [],
    phone: '',
    yearsExperience: '',
    education: '',
    summary: '',
    portfolio: '',
    linkedin: '',
    github: ''
  });
  const [loading, setLoading] = useState(true);
  const [projects, setProjects] = useState([]);
  // Track subscriptions for the logged in user. These are loaded from the
  // backend and used to determine the credit allowance based on the
  // subscription plan (e.g. Free vs Candidate Pro). See useEffect below.
  const [subscriptions, setSubscriptions] = useState([]);
  // Credit information derived from subscriptions and usage. The shape is
  // { planName: string, used: number, limit: number|Infinity }. Defaults
  // correspond to the Free plan which allows up to 10 saved items.
  const [creditInfo, setCreditInfo] = useState({ planName: 'Free', used: 0, limit: 10 });
  // skills options loaded from the backend. This array contains all tech and non-tech skills.
  const [skillsOptions, setSkillsOptions] = useState([]);
  const [locationOptions, setLocationOptions] = useState([]);

  const load = async () => {
    setLoading(true)
    const list = await fetchCandidates({ q: email })
    const me = list.find(c => (c.email||'').toLowerCase() === email.toLowerCase())
    if (me){
      setCand(me)
      const s = await getSaved(me.id)
      setSaved(s)
      setEdit({
        name: me.name || '',
        headline: me.headline || '',
        location: me.location || '',
        // skills stored as array
        skills: Array.isArray(me.skills) ? me.skills : [],
        phone: me.phone || '',
        yearsExperience: me.yearsExperience || '',
        education: me.education || '',
        summary: me.summary || '',
        portfolio: me.links?.portfolio || '',
        linkedin: me.links?.linkedin || '',
        github: me.links?.github || ''
      })
      // Load detailed projects for the candidate from the project API
      try {
        const res = await fetchProjects({ candidateId: me.id, limit: 100 })
        setProjects(Array.isArray(res.items) ? res.items : [])
      } catch (e) {
        console.error('Failed to load projects', e)
        setProjects([])
      }
    } else {
      setCand(null)
      setProjects([])
    }
    setLoading(false)
  }

  useEffect(()=>{ if(email) load() }, [email])

  // Load subscriptions whenever the user email changes. Only the active
  // subscriptions (status "active" and within start/end dates) are used when
  // computing credits. If no active subscription exists, the Free plan is
  // assumed.
  useEffect(() => {
    async function loadSubs() {
      if (!email) return;
      try {
        const mySubs = await fetchSubscriptions({ email });
        setSubscriptions(Array.isArray(mySubs) ? mySubs : []);
      } catch (err) {
        console.error('Failed to load subscriptions', err);
        setSubscriptions([]);
      }
    }
    loadSubs();
  }, [email]);

  // Compute credit usage and limits whenever saved items or subscriptions
  // change. The logic picks the subscription with the highest credit limit.
  useEffect(() => {
    // Determine active subscriptions: status === 'active' and date within
    // start/end range.  If a subscription has missing dates, treat it as
    // active by default.
    const now = new Date();
    const activeSubs = (subscriptions || []).filter((s) => {
      if (!s || typeof s !== 'object') return false;
      if (String(s.status || '').toLowerCase() !== 'active') return false;
      try {
        const start = s.startDate ? new Date(s.startDate) : null;
        const end = s.endDate ? new Date(s.endDate) : null;
        if (start && now < start) return false;
        if (end && now > end) return false;
      } catch (_) {
        // If date parsing fails, assume active
      }
      return true;
    });
    // Build a list of plan names from active subscriptions.  Fall back to
    // Free if none found.
    const planNames = activeSubs.map((s) => s.plan);
    // Mapping of plan names to credit limits for candidates.  Unlimited
    // plans are represented by Infinity.  Plans not listed default to 10.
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
    // Choose the plan with the largest credit limit; unlimited overrides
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
    // Compute used credits: sum of saved jobs and saved projects
    const used = (Array.isArray(saved?.savedJobs) ? saved.savedJobs.length : 0) +
                 (Array.isArray(saved?.savedProjects) ? saved.savedProjects.length : 0);
    setCreditInfo({ planName: selectedPlan, used, limit });
  }, [subscriptions, saved]);

  // Load available skills once on mount. Combine tech and nonTech lists into a single array.
  useEffect(() => {
    async function loadSkills() {
      try {
        const data = await fetchSkills();
        // Prefer the `all` array from the API if present; otherwise combine
        // tech and nonTech. This ensures support for various API shapes.
        const combined = Array.isArray(data.all) && data.all.length
          ? data.all
          : [
              ...(Array.isArray(data.tech) ? data.tech : []),
              ...(Array.isArray(data.nonTech) ? data.nonTech : []),
            ];
        // Deduplicate and sort the result.  Sorting ensures stable ordering.
        const unique = Array.from(new Set(combined)).sort((a, b) =>
          String(a).localeCompare(String(b)),
        );
        setSkillsOptions(unique);
      } catch (err) {
        console.error('Failed to load skills', err);
        setSkillsOptions([]);
      }
    }
    loadSkills();
    // Load available locations once on mount
    async function loadLocs() {
      try {
        const locs = await fetchLocations();
        setLocationOptions(Array.isArray(locs) ? locs : []);
      } catch (err) {
        console.error('Failed to load locations', err);
        setLocationOptions([]);
      }
    }
    loadLocs();
  }, []);

const handleUpload = async (type, file) => {
  if (!file) return;
  if (!user?.email) return notifyInfo('You must be logged in.');

  const email = (user.email || '').toLowerCase();

  try {
    // Try to find existing candidate for this user
    let list = await fetchCandidates({ q: email });
    let me = list.find((c) => (c.email || '').toLowerCase() === email.toLowerCase());

    // If candidate record does not exist yet, create it on the fly before uploading
    if (!me) {
      await upsertCandidate({
        name: edit.name || user.name || '',
        email,
        headline: edit.headline || '',
        location: edit.location || '',
        skills: Array.isArray(edit.skills)
          ? edit.skills.map((s) => s.trim()).filter(Boolean)
          : [],
      });

      const refreshed = await fetchCandidates({ q: email });
      me = refreshed.find((c) => (c.email || '').toLowerCase() === email.toLowerCase());
    }

    if (!me) {
      return notifyInfo('Create your profile first by saving details.');
    }

    const form = new FormData();
    form.append('file', file);

    // IMPORTANT: do not prefix with VITE_API_URL here; Vite proxy handles /api
    const url = `/api/candidates/${me.id}/${type}`;

    const res = await fetch(url, { method: 'POST', body: form });
    if (!res.ok) {
      console.error('Upload failed', await res.text());
      return notifyInfo('Upload failed. Please try again.');
    }
    const data = await res.json();

    // reload candidate profile
    await load();

    // optionally update local candidate record with new URLs
    if (data?.photoUrl || data?.resumeUrl) {
      setCand((prev) => ({
        ...(prev || me),
        ...(data.photoUrl ? { photoUrl: data.photoUrl } : {}),
        ...(data.resumeUrl ? { resumeUrl: data.resumeUrl } : {}),
      }));
    }

    alert(type === 'resume' ? 'Resume uploaded' : 'Photo uploaded');
  } catch (e) {
    console.error('Upload error', e);
    notifyInfo('Upload failed. Please try again.');
  }
};

const saveProfile = async () => {
  if (!user?.email) return notifyInfo('You must be logged in.');
  const email = (user.email || '').toLowerCase();

  // Create or update the basic candidate profile first
  await upsertCandidate({
    name: edit.name || user.name || '',
    email,
    headline: edit.headline || '',
    location: edit.location || '',
    skills: Array.isArray(edit.skills)
      ? edit.skills.map((s) => s.trim()).filter(Boolean)
      : [],
  });

  const list = await fetchCandidates({ q: email });
  const me = list.find((c) => (c.email || '').toLowerCase() === email.toLowerCase());
  if (!me) return;

  // Update additional professional details
  await updateCandidate(me.id, {
    phone: edit.phone,
    yearsExperience: edit.yearsExperience,
    education: edit.education,
    summary: edit.summary,
    links: {
      portfolio: edit.portfolio,
      linkedin: edit.linkedin,
      github: edit.github,
    },
  });

  await load();
  notifyInfo('Profile updated');
};


  if (loading) return <div className="container py-10"><p>Loading…</p></div>;

  return (
    <div className="min-h-screen grid md:grid-cols-2">
      {/* Left panel with network background and greeting */}
      <div className="hidden md:flex flex-col justify-center items-center p-8 bg-gray-50 dark:bg-zinc-900 relative">
        <img
          src={bgNetwork}
          alt="network background"
          className="absolute inset-0 w-full h-full object-cover opacity-20 dark:opacity-40"
        />
        <div className="relative z-10 text-center max-w-md">
          <h2 className="text-3xl font-extrabold mb-4 dark:text-white">
            Welcome back{user?.name ? `, ${user.name}` : ''}!
          </h2>
          <p className="text-sm opacity-80 dark:text-zinc-300">
            Your projects speak louder than words. Showcase your work and keep
            your profile up to date.
          </p>
        </div>
      </div>
      {/* Right panel with profile management */}
      <div className="p-8 space-y-6">
        <h1 className="text-2xl md:text-3xl font-bold">My Profile</h1>
        {/* Display subscription and credit usage information.  The message
          summarises the active plan name and shows the number of credits
          consumed versus the total allowance.  If the limit is unlimited,
          "Unlimited" is displayed instead of a numeric value. */}
        <div className="p-3 rounded-md bg-teal-50 border border-teal-200 text-teal-800">
          Plan: {creditInfo.planName || 'Free'} &mdash; Credits used: {creditInfo.used}
          {creditInfo.limit === Infinity ? ' / Unlimited' : ` / ${creditInfo.limit}`}
        </div>
        {/* Profile form always shown, even if candidate record does not yet exist */}
        <div className="card p-6">
          <h2 className="font-semibold mb-4">Profile Details</h2>
          <div className="grid gap-3">
            {/* Name, headline, phone, years of experience and education inputs */}
            {['name','headline','phone','yearsExperience','education'].map((k) => {
              // Common props for each input. Note: Do not spread the key via
              // commonProps; instead set key directly on the element to avoid
              // React warnings about passing key through props.
              const commonProps = {
                value: edit?.[k] || '',
                onChange: (e) => setEdit((v) => ({ ...v, [k]: e.target.value })),
                placeholder:
                  k === 'yearsExperience'
                    ? 'Years of experience'
                    : k.charAt(0).toUpperCase() + k.slice(1),
                className:
                  'rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-4 py-2',
              };
              if (k === 'yearsExperience') {
                return (
                  <input
                    key={k}
                    {...commonProps}
                    type="number"
                    min="0"
                    max="50"
                  />
                );
              }
              return <input key={k} {...commonProps} type={k === 'phone' ? 'tel' : 'text'} />;
            })}
            {/* Location selector using searchable select for better suggestions */}
            <div>
              <label className="text-sm opacity-70 block mb-1">Location</label>
              <SearchableSelect
                options={locationOptions}
                value={edit.location}
                onChange={(v) => setEdit((state) => ({ ...state, location: v }))}
                placeholder="Start typing to search…"
              />
            </div>
            {/* Skills multi-select */}
            <div>
              <label className="text-sm opacity-70 block mb-1">Skills</label>
              <SearchableMultiSelect
                options={skillsOptions}
                value={edit.skills}
                onChange={(vals) => setEdit((v) => ({ ...v, skills: vals }))}
                placeholder="Start typing to search and add skills…"
              />
            </div>
            {/* File upload fields for profile photo and resume. Resume uploading has been
              re‑enabled even though parsing is not available. Candidates can upload
              their resume and recruiters may download it. */}
            <div className="grid md:grid-cols-2 gap-3">
              <div>
                <label className="text-sm opacity-70">Profile Photo</label>
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => handleUpload('photo', e.target.files[0])}
                  className="block mt-1"
                />
                {cand?.photoUrl && (
                  <img
                    src={`${import.meta.env.VITE_API_URL}${cand.photoUrl}`}
                    alt="profile"
                    className="mt-2 h-20 w-20 rounded-full object-cover border"
                  />
                )}
              </div>
              <div>
                <label className="text-sm opacity-70">Resume</label>
                <input
                  type="file"
                  accept=".pdf,.doc,.docx"
                  onChange={(e) => handleUpload('resume', e.target.files[0])}
                  className="block mt-1"
                />
                {cand?.resumeUrl && (
                  <a
                    href={`${import.meta.env.VITE_API_URL}${cand.resumeUrl}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-2 block text-sm underline"
                  >
                    View Resume
                  </a>
                )}
              </div>
            </div>
            {/* Summary textarea */}
            <label className="text-sm opacity-70">Summary</label>
            <textarea
              value={edit.summary}
              onChange={(e) => setEdit((v) => ({ ...v, summary: e.target.value }))}
              rows={5}
              placeholder="Tell recruiters about your work, achievements, domains…"
              className="rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-4 py-2"
            />
            {/* Links inputs */}
            <div className="grid md:grid-cols-3 gap-3">
              <input
                value={edit.portfolio}
                onChange={(e) => setEdit((v) => ({ ...v, portfolio: e.target.value }))}
                placeholder="Portfolio URL"
                className="rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-4 py-2"
              />
              <input
                value={edit.linkedin}
                onChange={(e) => setEdit((v) => ({ ...v, linkedin: e.target.value }))}
                placeholder="LinkedIn URL"
                className="rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-4 py-2"
              />
              <input
                value={edit.github}
                onChange={(e) => setEdit((v) => ({ ...v, github: e.target.value }))}
                placeholder="GitHub URL"
                className="rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-4 py-2"
              />
            </div>
            <button className="btn btn-primary" onClick={saveProfile}>
              Save Profile
            </button>
          </div>
        </div>
        {/* Only show saved jobs and projects if candidate exists */}
        {cand && (
          <>
            {/* Saved jobs */}
            <div className="card p-6">
              <h2 className="font-semibold mb-4">Saved Jobs</h2>
              <ul className="space-y-2">
                {saved.savedJobs.map((j) => (
                  <li key={j} className="flex items-center justify-between">
                    <span>{j}</span>
                    <button
                      className="text-sm underline"
                      onClick={async () => {
                        const s = await unsaveJob(cand.id, j);
                        setSaved((prev) => ({ ...prev, savedJobs: s.savedJobs }));
                      }}
                    >
                      Remove
                    </button>
                  </li>
                ))}
                {!saved.savedJobs.length && <p className="opacity-70">No saved jobs yet.</p>}
              </ul>
            </div>
            {/* Projects */}
            <div className="card p-6">
              <h2 className="font-semibold mb-4">Your Projects</h2>
              <div className="mt-3 grid md:grid-cols-2 gap-4">
                {projects.map((p) => (
                  <div
                    key={p.id}
                    className="border rounded-xl p-3 flex flex-col gap-1 hover:shadow-lg transition"
                  >
                    <p className="font-semibold text-lg">{p.title}</p>
                    <p className="text-sm opacity-80 truncate">
                      {p.description || '—'}
                    </p>
                    <div className="flex flex-wrap gap-2 mt-1">
                      {(p.tech || []).map((t) => (
                        <span
                          key={t}
                          className="text-xs px-2 py-1 rounded-full border border-zinc-300 dark:border-zinc-700"
                        >
                          {t}
                        </span>
                      ))}
                    </div>
                    <div className="text-xs opacity-70 mt-auto">
                      {p.category ? `Category: ${p.category}` : ''}
                    </div>
                    <button
                      className="text-sm underline mt-2 self-start"
                      onClick={async () => {
                        try {
                          await deleteProj(p.id);
                          await load();
                        } catch (e) {
                          console.error(e);
                          notifyInfo('Failed to delete project');
                        }
                      }}
                    >
                      Delete
                    </button>
                  </div>
                ))}
                {projects.length === 0 && (
                  <p className="opacity-70">
                    No projects yet. Add one using the Add New Project button
                    below.
                  </p>
                )}
              </div>
            </div>
            <div className="flex justify-end">
              <Link to="/upload" className="btn btn-primary">
                Add New Project
              </Link>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
