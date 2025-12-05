import { notifySuccess, notifyError, notifyInfo } from '../utils/notify';
import { useEffect, useState } from 'react';
import { useAuth } from '../store/auth';
import {
  getAdminSkills,
  updateAdminSkills,
  getAdminLocations,
  updateAdminLocations,
} from '../services/admin';

/**
 * AdminData
 *
 * A simple interface for admins to manage the inbuilt data used throughout the site,
 * such as the lists of skills (tech and nonTech) and locations. Allows adding
 * and removing items and persisting the changes via the admin API. Only
 * accessible to admin users.
 */
export default function AdminData() {
  const { role } = useAuth();
  const [skills, setSkills] = useState({ tech: [], nonTech: [] });
  const [locations, setLocations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [newTech, setNewTech] = useState('');
  const [newNonTech, setNewNonTech] = useState('');
  const [newLocation, setNewLocation] = useState('');
  const [savingSkills, setSavingSkills] = useState(false);
  const [savingLocations, setSavingLocations] = useState(false);

  useEffect(() => {
    async function load() {
      try {
        const [skillsData, locData] = await Promise.all([
          getAdminSkills(),
          getAdminLocations(),
        ]);
        if (skillsData) setSkills(skillsData);
        if (locData && Array.isArray(locData.locations)) setLocations(locData.locations);
      } catch (e) {
        console.error('Failed to load admin data', e);
        setError('Unable to load data');
      } finally {
        setLoading(false);
      }
    }
    if (role === 'admin') load();
  }, [role]);

  if (role !== 'admin') {
    return (
      <div className="container py-10">
        <h1 className="text-xl font-bold">403 — Not allowed</h1>
        <p className="mt-2">This page is only for admin users.</p>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="container py-10">
        <p>Loading…</p>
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

  // Helper to remove an item from a list
  const removeFromList = (list, value) => list.filter((item) => item.toLowerCase() !== value.toLowerCase());

  const addTech = () => {
    const v = newTech.trim();
    if (!v) return;
    setSkills((prev) => {
      if (prev.tech.map((s) => s.toLowerCase()).includes(v.toLowerCase())) return prev;
      return { ...prev, tech: [...prev.tech, v] };
    });
    setNewTech('');
  };
  const addNonTech = () => {
    const v = newNonTech.trim();
    if (!v) return;
    setSkills((prev) => {
      if (prev.nonTech.map((s) => s.toLowerCase()).includes(v.toLowerCase())) return prev;
      return { ...prev, nonTech: [...prev.nonTech, v] };
    });
    setNewNonTech('');
  };
  const addLocation = () => {
    const v = newLocation.trim();
    if (!v) return;
    setLocations((prev) => {
      if (prev.map((s) => s.toLowerCase()).includes(v.toLowerCase())) return prev;
      return [...prev, v];
    });
    setNewLocation('');
  };

  const saveSkills = async () => {
    setSavingSkills(true);
    try {
      await updateAdminSkills(skills);
      notifyInfo('Skills updated');
    } catch (e) {
      console.error('Failed to update skills', e);
      notifyInfo('Failed to update skills');
    } finally {
      setSavingSkills(false);
    }
  };
  const saveLocations = async () => {
    setSavingLocations(true);
    try {
      await updateAdminLocations({ locations });
      notifyInfo('Locations updated');
    } catch (e) {
      console.error('Failed to update locations', e);
      notifyInfo('Failed to update locations');
    } finally {
      setSavingLocations(false);
    }
  };

  return (
    <div className="container py-10 space-y-8 max-w-3xl">
      <div>
        <h1 className="text-2xl md:text-3xl font-bold">Manage Site Data</h1>
        <p className="mt-1 text-sm opacity-70">
          Add or remove options from dropdown lists like skills and locations.
        </p>
      </div>
      {/* Skills management */}
      <div className="card p-6 space-y-4">
        <h2 className="text-lg font-semibold">Skills</h2>
        <div className="grid md:grid-cols-2 gap-4">
          {/* Tech skills */}
          <div>
            <h3 className="font-medium mb-2">Tech Skills</h3>
            <div className="flex flex-wrap gap-2 mb-2">
              {skills.tech.map((skill) => (
                <span
                  key={skill}
                  className="inline-flex items-center px-2 py-1 text-xs bg-sky-100 dark:bg-sky-800 rounded-full"
                >
                  {skill}
                  <button
                    className="ml-1 text-red-500 hover:text-red-700"
                    title="Remove"
                    onClick={() =>
                      setSkills((prev) => ({ ...prev, tech: removeFromList(prev.tech, skill) }))
                    }
                  >
                    ×
                  </button>
                </span>
              ))}
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={newTech}
                onChange={(e) => setNewTech(e.target.value)}
                placeholder="Add tech skill"
                className="flex-1 rounded-md border border-zinc-300 dark:border-zinc-600 px-2 py-1 text-sm"
              />
              <button onClick={addTech} className="btn btn-sm">Add</button>
            </div>
          </div>
          {/* Non-tech skills */}
          <div>
            <h3 className="font-medium mb-2">Non‑Tech Skills</h3>
            <div className="flex flex-wrap gap-2 mb-2">
              {skills.nonTech.map((skill) => (
                <span
                  key={skill}
                  className="inline-flex items-center px-2 py-1 text-xs bg-emerald-100 dark:bg-emerald-800 rounded-full"
                >
                  {skill}
                  <button
                    className="ml-1 text-red-500 hover:text-red-700"
                    title="Remove"
                    onClick={() =>
                      setSkills((prev) => ({ ...prev, nonTech: removeFromList(prev.nonTech, skill) }))
                    }
                  >
                    ×
                  </button>
                </span>
              ))}
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={newNonTech}
                onChange={(e) => setNewNonTech(e.target.value)}
                placeholder="Add non‑tech skill"
                className="flex-1 rounded-md border border-zinc-300 dark:border-zinc-600 px-2 py-1 text-sm"
              />
              <button onClick={addNonTech} className="btn btn-sm">Add</button>
            </div>
          </div>
        </div>
        <button
          className="btn btn-primary mt-4"
          onClick={saveSkills}
          disabled={savingSkills}
        >
          {savingSkills ? 'Saving…' : 'Save Skills'}
        </button>
      </div>
      {/* Locations management */}
      <div className="card p-6 space-y-4">
        <h2 className="text-lg font-semibold">Locations</h2>
        <div className="flex flex-wrap gap-2 mb-2">
          {locations.map((loc) => (
            <span
              key={loc}
              className="inline-flex items-center px-2 py-1 text-xs bg-indigo-100 dark:bg-indigo-800 rounded-full"
            >
              {loc}
              <button
                className="ml-1 text-red-500 hover:text-red-700"
                title="Remove"
                onClick={() => setLocations((prev) => removeFromList(prev, loc))}
              >
                ×
              </button>
            </span>
          ))}
        </div>
        <div className="flex gap-2">
          <input
            type="text"
            value={newLocation}
            onChange={(e) => setNewLocation(e.target.value)}
            placeholder="Add location"
            className="flex-1 rounded-md border border-zinc-300 dark:border-zinc-600 px-2 py-1 text-sm"
          />
          <button onClick={addLocation} className="btn btn-sm">Add</button>
        </div>
        <button
          className="btn btn-primary mt-4"
          onClick={saveLocations}
          disabled={savingLocations}
        >
          {savingLocations ? 'Saving…' : 'Save Locations'}
        </button>
      </div>
    </div>
  );
}