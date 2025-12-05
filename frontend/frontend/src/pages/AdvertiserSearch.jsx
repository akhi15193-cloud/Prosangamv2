import { useEffect, useState } from 'react';
import { useAuth } from '../store/auth';
import api from '../services/api';
import { fetchAds } from '../services/ads';
import { fetchSkills } from '../services/skills';
import { fetchLocations } from '../services/locations';
import { recordAdClick } from '../services/ads';
import SearchableSelect from '../components/SearchableSelect';

/**
 * AdvertiserSearch
 *
 * Allows advertisers to search for candidates and recommend their ads to them. An
 * advertiser can filter by keyword, skill, location and experience range, then
 * click "Recommend" on a candidate to record an advertisement click. The
 * advertiser must first select one of their active ads.
 */
export default function AdvertiserSearch() {
  const { user } = useAuth();
  const [ads, setAds] = useState([]);
  const [selectedAd, setSelectedAd] = useState('');
  const [q, setQ] = useState('');
  const [skill, setSkill] = useState('');
  const [location, setLocation] = useState('');
  const [expMin, setExpMin] = useState('');
  const [expMax, setExpMax] = useState('');
  const [results, setResults] = useState([]);
  const [skillsOptions, setSkillsOptions] = useState([]);
  const [locationOptions, setLocationOptions] = useState([]);
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    async function load() {
      // Load own ads
      try {
        const myAds = await fetchAds();
        setAds(Array.isArray(myAds) ? myAds : []);
      } catch (err) {
        console.error('Failed to load ads', err);
        setAds([]);
      }
      // Load skill and location options
      try {
        const sk = await fetchSkills();
        const combined = [];
        if (Array.isArray(sk.tech)) combined.push(...sk.tech);
        if (Array.isArray(sk.nonTech)) combined.push(...sk.nonTech);
        setSkillsOptions(Array.from(new Set(combined)));
        const locs = await fetchLocations();
        setLocationOptions(Array.isArray(locs) ? locs : []);
      } catch (err) {
        console.error('Failed to load skill/location options', err);
      }
    }
    load();
  }, []);

  // Search candidates
  const handleSearch = async () => {
    setLoading(true);
    setMessage('');
    try {
      const params = {};
      if (q) params.q = q;
      if (skill) params.skill = skill;
      if (location) params.location = location;
      // Fetch candidates from the public endpoint.  The API may return
      // either a plain array or an object containing a `results` property
      // depending on the implementation.  Normalise to an array before
      // client‑side filtering so that an object response (e.g.,
      // `{ ok: true, results: [...] }`) does not cause the results to
      // always be empty.  See README_SEARCH_AND_ADMIN_FIX for details.
      const res = await api.get('/candidates', { params });
      let dataArr = [];
      const body = res?.data;
      if (Array.isArray(body)) {
        dataArr = body;
      } else if (Array.isArray(body?.results)) {
        dataArr = body.results;
      } else if (Array.isArray(body?.rows)) {
        dataArr = body.rows;
      } else if (Array.isArray(body?.data)) {
        dataArr = body.data;
      }
      // Filter by experience range client‑side.  The backend does not
      // support expMin/expMax on the public `/candidates` route, so we
      // perform the check here after normalising the response.  Use
      // `yearsExperience` if present, otherwise default to `0`.
      if (expMin || expMax) {
        const minVal = expMin ? parseFloat(expMin) : null;
        const maxVal = expMax ? parseFloat(expMax) : null;
        dataArr = dataArr.filter((c) => {
          const yrs = parseFloat(c.yearsExperience ?? c.experience ?? 0) || 0;
          if (minVal !== null && !Number.isNaN(minVal) && yrs < minVal) return false;
          if (maxVal !== null && !Number.isNaN(maxVal) && yrs > maxVal) return false;
          return true;
        });
      }
      setResults(dataArr);
    } catch (err) {
      console.error('Failed to search candidates', err);
      setMessage('Failed to search. Please try again.');
      setResults([]);
    } finally {
      setLoading(false);
    }
  };

  // Recommend candidate: record ad click
  const handleRecommend = async (candidateId) => {
    if (!selectedAd) {
      setMessage('Please select an ad campaign to recommend.');
      return;
    }
    try {
      await recordAdClick(selectedAd);
      setMessage('Recommendation recorded!');
    } catch (err) {
      console.error('Failed to record click', err);
      setMessage('Failed to record recommendation');
    }
  };

  if (!user || user.role !== 'advertiser') {
    return (
      <div className="container py-10">
        <h1 className="text-xl font-bold">403 — Not allowed</h1>
        <p>This page is only available to advertisers.</p>
      </div>
    );
  }

  return (
    <div className="container py-10 space-y-8">
      <h1 className="text-2xl md:text-3xl font-bold">Search Candidates (Advertiser)</h1>
      <p className="opacity-70 max-w-prose">
        Find the right learners by searching candidates and recommending your course. Select an active ad from the list
        below, then filter candidates by keywords, skills, location and experience.
      </p>
      {message && <div className="p-3 bg-green-100 text-green-700 rounded-md">{message}</div>}
      <div className="grid md:grid-cols-3 gap-4 items-end">
        <input
          type="text"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Keyword or name"
          className="rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-4 py-2"
        />
        <SearchableSelect
          options={skillsOptions}
          value={skill}
          onChange={setSkill}
          placeholder="Skill (optional)"
        />
        <SearchableSelect
          options={locationOptions}
          value={location}
          onChange={setLocation}
          placeholder="Location (optional)"
        />
        <input
          type="number"
          min="0"
          max="50"
          value={expMin}
          onChange={(e) => setExpMin(e.target.value)}
          placeholder="Exp min"
          className="rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-4 py-2"
        />
        <input
          type="number"
          min="0"
          max="50"
          value={expMax}
          onChange={(e) => setExpMax(e.target.value)}
          placeholder="Exp max"
          className="rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-4 py-2"
        />
        <button onClick={handleSearch} className="btn btn-primary">Search</button>
      </div>
      <div>
        <label className="block mb-1">Select Ad Campaign</label>
        <select
          value={selectedAd}
          onChange={(e) => setSelectedAd(e.target.value)}
          className="w-full md:w-1/3 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-4 py-2"
        >
          <option value="">-- Select your ad --</option>
          {ads.map((ad) => (
            <option key={ad.id} value={ad.id}>
              {ad.title}
            </option>
          ))}
        </select>
      </div>
      {loading ? (
        <p>Searching...</p>
      ) : (
        <div className="space-y-4">
          {results.length === 0 ? (
            <p>No candidates found.</p>
          ) : (
            results.map((cand) => (
              <div key={cand.id} className="border rounded-lg p-4 flex justify-between items-start bg-white dark:bg-zinc-900">
                <div>
                  <h3 className="text-lg font-semibold mb-1">{cand.name}</h3>
                  <p className="text-sm opacity-80">{cand.headline}</p>
                  <p className="text-sm opacity-70">{cand.location}</p>
                  <div className="flex flex-wrap gap-2 mt-2 text-xs">
                    {(cand.skills || []).map((s) => (
                      <span key={s} className="px-2 py-1 bg-gray-200 dark:bg-zinc-800 rounded-full">{s}</span>
                    ))}
                  </div>
                </div>
                <button onClick={() => handleRecommend(cand.id)} className="btn btn-primary">Recommend</button>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}