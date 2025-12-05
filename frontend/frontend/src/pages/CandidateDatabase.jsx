import { useEffect, useState } from 'react';
import { useAuth } from '../store/auth';
import { fetchSecureCandidates } from '../services/candidates';
import { getShortlist, addShortlist, removeShortlist } from '../services/shortlist';
import { fetchSkills } from '../services/skills';
import Pagination from '../components/Pagination.jsx';
import { fetchLocations } from '../services/locations';

/**
 * CandidateDatabase
 *
 * Displays a searchable directory of all candidates including their contact
 * details (email and phone if available). This page is accessible only to
 * recruiters, advertisers and admins with an active paid subscription. It
 * provides filters for keyword, skill, location and experience range.
 */
export default function CandidateDatabase() {
  const { user, token, role } = useAuth();
  // Search parameters
  const [q, setQ] = useState('');
  const [skill, setSkill] = useState('');
  const [location, setLocation] = useState('');
  const [minExp, setMinExp] = useState('');
  const [maxExp, setMaxExp] = useState('');
  const [results, setResults] = useState([]);
  const [page, setPage] = useState(1);
  const PAGE_SIZE = 20;
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');
  const [skillsOptions, setSkillsOptions] = useState([]);
  const [locationOptions, setLocationOptions] = useState([]);

  // Track shortlisted candidate IDs for the current user
  const [shortlistedSet, setShortlistedSet] = useState(new Set());

  // Load skills and location options on mount
  useEffect(() => {
    (async () => {
      try {
        const sk = await fetchSkills();
        const combined = [];
        if (Array.isArray(sk.tech)) combined.push(...sk.tech);
        if (Array.isArray(sk.nonTech)) combined.push(...sk.nonTech);
        setSkillsOptions(Array.from(new Set(combined)));
        const locs = await fetchLocations();
        setLocationOptions(Array.isArray(locs) ? locs : []);
      } catch (err) {
        console.error('Failed to load skills/locations', err);
        setSkillsOptions([]);
        setLocationOptions([]);
      }
    })();
  }, []);

  // Load existing shortlist on mount if user has a valid email. The shortlist API
  // returns candidate objects with status; we extract their IDs into a Set for quick lookup.
  useEffect(() => {
    async function loadShortlist() {
      try {
        if (!user?.email) {
          setShortlistedSet(new Set());
          return;
        }
        const list = await getShortlist(user.email);
        const ids = (Array.isArray(list) ? list : []).map((c) => c.id || c.candidateId).filter(Boolean);
        setShortlistedSet(new Set(ids));
      } catch (err) {
        console.error('Failed to load shortlist', err);
        setShortlistedSet(new Set());
      }
    }
    loadShortlist();
  }, [user?.email]);


  const paginatedResults = (() => {
    const start = (page - 1) * PAGE_SIZE;
    return results.slice(start, start + PAGE_SIZE);
  })();

  const handleSearch = async () => {
    setLoading(true);
    setMessage('');
    setResults([]);
    try {
      const params = {};
      if (q) params.q = q;
      if (skill) params.skill = skill;
      if (location) params.location = location;
      if (minExp) params.minExp = minExp;
      if (maxExp) params.maxExp = maxExp;
      const data = await fetchSecureCandidates(params, token);
      setResults(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error('Candidate DB search failed', err);
      // If backend returns 403, err.status may be set on error object
      const status = err.status || err.response?.status;
      if (status === 403 && role !== 'admin') {
        setMessage('A paid subscription is required to access the candidate database.');
      } else {
        setMessage(err.message || 'Failed to fetch candidates');
      }
    } finally {
      setLoading(false);
    }
  };

  // Toggle shortlist status for a specific candidate. Uses the recruiter shortlist API.
  const toggleShortlist = async (candidateId) => {
    if (!user?.email) return;
    try {
      if (shortlistedSet.has(candidateId)) {
        await removeShortlist(user.email, candidateId);
        setShortlistedSet((prev) => {
          const copy = new Set([...prev]);
          copy.delete(candidateId);
          return copy;
        });
      } else {
        await addShortlist(user.email, candidateId);
        setShortlistedSet((prev) => new Set([...prev, candidateId]));
      }
    } catch (err) {
      console.error('Failed to toggle shortlist', err);
    }
  };

  // Determine if the user is allowed to access this page (role check only; subscription enforced on API)
  const allowedRoles = ['recruiter', 'advertiser', 'admin'];
  if (!user || !allowedRoles.includes(role)) {
    return (
      <div className="container py-10">
        <h1 className="text-xl font-bold">403 — Not allowed</h1>
        <p>This page is only available to paid recruiters, advertisers and admins.</p>
      </div>
    );
  }

  return (
    <div className="container py-10 space-y-8">
      <h1 className="text-2xl md:text-3xl font-bold">Candidate Database</h1>
      <p className="opacity-70 max-w-prose">
        Browse and filter candidates by skill, location and experience range. Paid recruiter/advertiser accounts
        see full candidate contact details. Admins have full access for monitoring and support.
      </p>
      {message && (
        <div className="p-3 rounded-md bg-red-100 text-red-700 dark:bg-red-800/40 dark:text-red-200">
          {message}
        </div>
      )}
      <div className="grid md:grid-cols-4 gap-4 items-end">
        <input
          type="text"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Keyword (name, email, skill, project)"
          className="rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-4 py-2"
        />
        <select
          value={skill}
          onChange={(e) => setSkill(e.target.value)}
          className="rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-4 py-2"
        >
          <option value="">Skill (any)</option>
          {skillsOptions.map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>
        <select
          value={location}
          onChange={(e) => setLocation(e.target.value)}
          className="rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-4 py-2"
        >
          <option value="">Location (any)</option>
          {locationOptions.map((l) => (
            <option key={l} value={l}>{l}</option>
          ))}
        </select>
        <div className="flex gap-2">
          <input
            type="number"
            min="0"
            max="50"
            value={minExp}
            onChange={(e) => setMinExp(e.target.value)}
            placeholder="Min exp"
            className="rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-4 py-2 w-full"
          />
          <input
            type="number"
            min="0"
            max="50"
            value={maxExp}
            onChange={(e) => setMaxExp(e.target.value)}
            placeholder="Max exp"
            className="rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-4 py-2 w-full"
          />
        </div>
        <button onClick={handleSearch} className="btn btn-primary md:col-span-4 w-full md:w-auto mt-2 md:mt-0">Search</button>
      </div>
      {loading ? (
        <p>Loading candidates...</p>
      ) : (
        <div className="space-y-4">
          {results.length === 0 ? (
            <p>No candidates found or you do not have access.</p>
          ) : (
            paginatedResults.map((c) => {
              const isShortlisted = shortlistedSet.has(c.id);
              const apiBaseUrl = import.meta.env.VITE_API_URL || '';
              const resumeUrl = c.resumeUrl
                ? c.resumeUrl.startsWith('http')
                  ? c.resumeUrl
                  : `${apiBaseUrl}${c.resumeUrl}`
                : null;
            
  // Reset to first page when results change
  useEffect(() => {
    setPage(1);
  }, [results]);
  return (
                <div
                  key={c.id}
                  className="border border-zinc-200 dark:border-zinc-700 rounded-xl p-4 bg-white dark:bg-zinc-900 shadow-sm flex flex-col md:flex-row justify-between items-start md:items-center gap-4"
                >
                  <div className="flex-1">
                    <div className="font-semibold text-lg">{c.name}</div>
                    {c.headline && <div className="text-sm opacity-80">{c.headline}</div>}
                    <div className="mt-2 text-sm flex flex-wrap gap-4">
                      <span>
                        <span className="font-medium">Email:</span> {c.email || 'N/A'}
                      </span>
                      <span>
                        <span className="font-medium">Phone:</span> {c.phone || 'N/A'}
                      </span>
                    </div>
                    <div className="mt-1 text-sm flex flex-wrap gap-4">
                      <span>
                        <span className="font-medium">Location:</span> {c.location || '-'}
                      </span>
                      <span>
                        <span className="font-medium">Experience:</span> {c.yearsExperience || '0'} yrs
                      </span>
                    </div>
                    <div className="mt-1 text-sm">
                      <span className="font-medium">Skills:</span> {(c.skills || []).join(', ') || '-'}
                    </div>
                    {c.summary && (
                      <div className="mt-2 text-sm opacity-80 max-w-2xl">
                        {c.summary}
                      </div>
                    )}
                  </div>
                  <div className="flex flex-col gap-2 md:items-end">
                    <a
                      href={`/candidates/${c.id}`}
                      className="btn btn-sm btn-secondary"
                    >
                      View Profile
                    </a>
                    {resumeUrl && (
                      <a
                        href={resumeUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn btn-sm btn-outline"
                      >
                        View Resume
                      </a>
                    )}
                    <button
                      onClick={() => toggleShortlist(c.id)}
                      className={`btn btn-sm ${isShortlisted ? 'btn-outline' : 'btn-primary'}`}
                    >
                      {isShortlisted ? 'Remove' : 'Shortlist'}
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}