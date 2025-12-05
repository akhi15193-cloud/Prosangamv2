import { useEffect, useState } from 'react';
import SearchableSelect from '../components/SearchableSelect.jsx';
import { useAuth } from '../store/auth';
import { upsertRecruiter, getRecruiter } from '../services/recruiters';
import bgNetwork from '../assets/bg-network.png';

/**
 * RecruiterProfile
 *
 * A detailed profile page for recruiters. Allows recruiters to view and update
 * their personal and professional details. Supported fields include name,
 * company, location, phone, summary/bio, website and LinkedIn. Additional
 * fields can be added to the backend `/api/recruiters/upsert` endpoint.
 */
const LOCATION_OPTIONS = ['Remote','Bengaluru','Hyderabad','Pune','Chennai','Delhi NCR','Mumbai','Kolkata','Ahmedabad','Jaipur'];

export default function RecruiterProfile() {
  const { user, role, setUser } = useAuth();
  // Restrict access to recruiters
  if (role !== 'recruiter') {
    return (
      <div className="container py-10">
        <h1 className="text-xl font-bold">403 — Not allowed</h1>
        <p className="mt-2">This page is only for recruiters.</p>
      </div>
    );
  }

  // Form state for recruiter fields. Defaults to empty strings until loaded.
  const [form, setForm] = useState({
    name: user?.name || '',
    company: '',
    location: '',
    phone: '',
    summary: '',
    website: '',
    linkedin: '',
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState('');

  // Load recruiter details from the backend when the component mounts
    useEffect(() => {
    const load = async () => {
      if (!user?.email) return;
      setLoading(true);

      const key = `prosangam_recruiter_profile_${user.email.toLowerCase()}`;
      let cached = null;

      // 1) Hydrate from any cached profile in localStorage so the UI keeps
      //    values even if the backend returns a partial record.
      try {
        const raw = localStorage.getItem(key);
        if (raw) {
          cached = JSON.parse(raw);
          setForm((prev) => ({ ...prev, ...cached }));
        }
      } catch {
        // ignore bad cache
      }

      try {
        // 2) Fetch the latest profile from the backend
        const data = await getRecruiter(user.email);
        const backendProfile = {
          name: data.name || user.name || '',
          company: data.company ?? '',
          location: data.location ?? '',
          phone: data.phone ?? '',
          summary: data.summary ?? '',
          website: data.website ?? '',
          linkedin: data.linkedin ?? '',
        };

        // 3) Merge backend + cache. If backend sends empty but cache has
        //    non-empty, keep the cached value (latest UI edit).
        const merged = { ...backendProfile };
        if (cached) {
          ['name', 'company', 'location', 'phone', 'summary', 'website', 'linkedin'].forEach((field) => {
            const fromCache = cached[field];
            const fromBackend = backendProfile[field];
            if (
              typeof fromCache === 'string' &&
              fromCache.trim() &&
              (fromBackend === undefined || fromBackend === null || String(fromBackend).trim() === '')
            ) {
              merged[field] = fromCache;
            }
          });
        }

        setForm((prev) => ({ ...prev, ...merged }));
        try {
          localStorage.setItem(key, JSON.stringify({ email: user.email, ...merged }));
        } catch {
          // ignore storage errors
        }
      } catch (err) {
        console.error('Failed to load recruiter profile', err);
      } finally {
        setLoading(false);
      }
    };
    load();
    // Only run on mount / user email change
  }, [user?.email]);


  const onChange = (key) => (e) => {
    const value = e.target.value;
    setForm((f) => ({ ...f, [key]: value }));
  };

  const save = async () => {
    if (!user?.email) return;
    setSaving(true);
    setStatus('Saving…');
    try {
      const payload = { email: user.email, ...form };
      // Persist updated fields to the backend. The email is required for lookup.
      await upsertRecruiter(payload);

      // Cache latest profile so that refreshes keep the values even if the
      // backend still returns a partial record.
      try {
        const key = `prosangam_recruiter_profile_${user.email.toLowerCase()}`;
        localStorage.setItem(key, JSON.stringify(payload));
      } catch {
        // ignore storage errors
      }

      // Update local auth store for name change
      setUser({ ...(user || {}), name: form.name });
      setStatus('Profile updated');
    } catch (err) {
      console.error(err);
      setStatus('Failed to update profile');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <div className="container py-10">Loading…</div>;
  }

  return (
    <div className="min-h-screen grid md:grid-cols-2">
      {/* Left network panel */}
      <div className="hidden md:flex flex-col justify-center items-center p-8 bg-gray-50 dark:bg-zinc-900 relative">
        <img
          src={bgNetwork}
          alt="network background"
          className="absolute inset-0 w-full h-full object-cover opacity-20 dark:opacity-40"
        />
        <div className="relative z-10 text-center max-w-md">
          <h2 className="text-3xl font-extrabold mb-4 dark:text-white">
            Your Recruiter Profile
          </h2>
          <p className="text-sm opacity-80 dark:text-zinc-300">
            Let candidates learn more about you and your company. Fill in your
            details below to build trust and attract talent.
          </p>
        </div>
      </div>
      {/* Right form panel */}
      <div className="p-8 max-w-xl mx-auto space-y-6">
        <h1 className="text-2xl md:text-3xl font-bold mb-4">My Profile</h1>
        <div className="card p-6">
          <div className="grid gap-4">
            <label className="text-sm opacity-70">Email</label>
            <input
              type="email"
              value={user?.email || ''}
              disabled
              className="rounded-xl border border-zinc-300 dark:border-zinc-700 bg-gray-100 dark:bg-zinc-900 px-4 py-2"
            />
            <label className="text-sm opacity-70 mt-2">Name</label>
            <input
              type="text"
              value={form.name}
              onChange={onChange('name')}
              className="rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-4 py-2"
            />
            <label className="text-sm opacity-70 mt-2">Company</label>
            <input
              type="text"
              value={form.company}
              onChange={onChange('company')}
              className="rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-4 py-2"
            />
            <label className="text-sm opacity-70 mt-2">Location</label>
            <input
              type="text"
              value={form.location}
              onChange={onChange('location')}
              className="rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-4 py-2"
            />
            <label className="text-sm opacity-70 mt-2">Phone</label>
            <input
              type="text"
              value={form.phone}
              onChange={onChange('phone')}
              className="rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-4 py-2"
            />
            <label className="text-sm opacity-70 mt-2">Summary</label>
            <textarea
              value={form.summary}
              onChange={onChange('summary')}
              rows={4}
              placeholder="Tell candidates about your company, values, or yourself…"
              className="rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-4 py-2"
            />
            <label className="text-sm opacity-70 mt-2">Website</label>
            <input
              type="text"
              value={form.website}
              onChange={onChange('website')}
              placeholder="https://"
              className="rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-4 py-2"
            />
            <label className="text-sm opacity-70 mt-2">LinkedIn</label>
            <input
              type="text"
              value={form.linkedin}
              onChange={onChange('linkedin')}
              placeholder="https://linkedin.com/in/…"
              className="rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-4 py-2"
            />
            <button
              disabled={saving}
              onClick={save}
              className="btn btn-primary mt-4"
            >
              Save Profile
            </button>
            {status && (
              <p className="mt-2 text-sm opacity-80">{status}</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}