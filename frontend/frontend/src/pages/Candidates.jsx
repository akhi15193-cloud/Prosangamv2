import { useEffect, useState } from 'react'
import { fetchCandidates } from '../services/candidates'
import { fetchSkills } from '../services/skills'
import { fetchLocations } from '../services/locations'
import SearchableSelect from '../components/SearchableSelect'
import { useAuth } from '../store/auth'
import { logSearch } from '../services/recruiters'
import CandidateCard from '../components/CandidateCard'

export default function Candidates(){
  const { role, user } = useAuth();
  const email = user?.email || 'demo@prosangam.in';
  const [list, setList] = useState([]);
  const [q, setQ] = useState('');
  const [skill, setSkill] = useState('');
  const [tag, setTag] = useState('');
  const [location, setLocation] = useState('');
  // New state for searching within summaries/resumes
  const [resume, setResume] = useState('');
  // Experience range filters (min and max)
  const [expMin, setExpMin] = useState('');
  const [expMax, setExpMax] = useState('');
  const [loading, setLoading] = useState(true);

  // Options for autocompletion
  const [skillOptions, setSkillOptions] = useState([]);
  const [locationOptions, setLocationOptions] = useState([]);
  const [nameOptions, setNameOptions] = useState([]);

  // Prefill search state from URL (?pref=...) after state hooks are defined.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const pref = params.get('pref');
    try {
      if (pref) {
        const o = JSON.parse(pref);
        if (o.q) setQ(o.q);
        if (o.skill) setSkill(o.skill);
        if (o.tag) setTag(o.tag);
        if (o.location) setLocation(o.location);
        if (o.resume) setResume(o.resume);
      }
    } catch {
      /* ignore parse errors */
    }
  }, []);

  const load = async () => {
    setLoading(true);
    const data = await fetchCandidates({ q, skill, tag, location, resume });
    // Client-side filter by experience range. Convert yearsExperience to number.
    let arr = Array.isArray(data) ? data : [];
    arr = arr.filter((cand) => {
      const years = parseFloat(cand.yearsExperience || cand.experience || '');
      if (expMin && expMax) {
        const minVal = parseFloat(expMin);
        const maxVal = parseFloat(expMax);
        if (!isNaN(years) && !isNaN(minVal) && !isNaN(maxVal)) {
          return years >= minVal && years <= maxVal;
        }
      } else if (expMin) {
        const minVal = parseFloat(expMin);
        if (!isNaN(years) && !isNaN(minVal)) {
          return years >= minVal;
        }
      } else if (expMax) {
        const maxVal = parseFloat(expMax);
        if (!isNaN(years) && !isNaN(maxVal)) {
          return years <= maxVal;
        }
      }
      return true;
    });
    setList(arr);
    setLoading(false);
    // Persist recruiter search history if logged in as recruiter
    if (role === 'recruiter') {
      try {
        await logSearch(email, JSON.stringify({ q, skill, tag, location, resume }));
      } catch {
        // ignore logging errors
      }
    }
  };

  // Initial load
  useEffect(() => {
    load();
    // Also preload options for inputs
    (async () => {
      try {
        const skills = await fetchSkills();
        const locs = await fetchLocations();
        // Flatten both tech and nonTech skills into a single array
        const allSkills = [
          ...(skills?.tech || []),
          ...(skills?.nonTech || []),
        ];
        setSkillOptions(allSkills);
        setLocationOptions(locs || []);
      } catch (e) {
        console.error('Failed to fetch skills or locations', e);
      }
      // Preload candidate names for suggestion
      try {
        const all = await fetchCandidates({});
        setNameOptions(
          Array.isArray(all) ? all.map((c) => c.name || '').filter(Boolean) : [],
        );
      } catch (e) {
        console.error('Failed to preload candidate names', e);
      }
    })();
  }, []);

  return (
    <div className="container py-10">
      <h1 className="text-2xl md:text-3xl font-bold">Search Candidates by Projects &amp; Resumes</h1>
      <div className="mt-4 grid md:grid-cols-7 gap-3">
        {/* Keyword search with suggestions for candidate names */}
        <div>
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Keyword (name, project, skill)"
            list="nameSuggestions"
            className="rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-4 py-2 w-full"
          />
          <datalist id="nameSuggestions">
            {nameOptions.map((n, i) => (
              <option key={`name-${i}`} value={n} />
            ))}
          </datalist>
        </div>
        {/* Skill search with suggestions */}
        <div>
          {/* Use SearchableSelect for skills to prevent datalist overflow */}
          <SearchableSelect
            options={skillOptions}
            value={skill}
            onChange={(val) => setSkill(val)}
            placeholder="Skill (e.g., React)"
          />
        </div>
        {/* Tag search (no suggestions available yet) */}
        <input
          value={tag}
          onChange={(e) => setTag(e.target.value)}
          placeholder="Project Tag (e.g., Dashboard)"
          className="rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-4 py-2"
        />
        {/* Location search with suggestions */}
        <div>
          {/* Use SearchableSelect for locations to prevent datalist overflow */}
          <SearchableSelect
            options={locationOptions}
            value={location}
            onChange={(val) => setLocation(val)}
            placeholder="Location"
          />
        </div>
        {/* Experience range filters */}
        <div>
          <input
            type="number"
            min="0"
            max="50"
            value={expMin}
            onChange={(e) => setExpMin(e.target.value)}
            placeholder="Exp min"
            className="rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-4 py-2 w-full"
          />
        </div>
        <div>
          <input
            type="number"
            min="0"
            max="50"
            value={expMax}
            onChange={(e) => setExpMax(e.target.value)}
            placeholder="Exp max"
            className="rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-4 py-2 w-full"
          />
        </div>
        {/* Resume keyword search (no suggestions yet) */}
        <input
          value={resume}
          onChange={(e) => setResume(e.target.value)}
          placeholder="Resume/Summary keyword"
          className="rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-4 py-2"
        />
      </div>
      <div className="mt-3">
        <button className="btn btn-primary" onClick={load}>Search</button>
      </div>
      <div className="mt-6">
        {loading ? <p>Loading...</p> : (
          list.length ? (
            <div className="grid md:grid-cols-2 gap-6">
              {list.map(c => <CandidateCard key={c.id} c={c} />)}
            </div>
          ) : <p>No candidates found.</p>
        )}
      </div>
    </div>
  )
}

// Inline detail viewer below the grid
// The inline detail component was removed as the search page now links
// directly to the full candidate profile.  If a quick view is desired
// in the future, it can be implemented here and passed a candidate
// object.
