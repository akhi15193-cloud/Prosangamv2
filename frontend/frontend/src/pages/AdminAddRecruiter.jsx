import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../store/auth';
import { createAdminRecruiter } from '../services/admin';

/**
 * AdminAddRecruiter
 *
 * A form for administrators to add a new recruiter/company on behalf of
 * employers. Collects the same information a recruiter would normally
 * provide when setting up their profile, including login credentials and
 * company details. Upon successful creation the admin is redirected back
 * to the users page.
 */
export default function AdminAddRecruiter() {
  const navigate = useNavigate();
  const { role } = useAuth();
  // Redirect non-admin users
  if (role !== 'admin') {
    return (
      <div className="container py-10">
        <h1 className="text-xl font-bold">403 — Not allowed</h1>
        <p className="mt-2">This page is only for admin users.</p>
      </div>
    );
  }

  // Form state. We keep password separate so that credentials can be entered
  // for the new recruiter. All fields default to empty strings.
  const [form, setForm] = useState({
    name: '',
    email: '',
    password: '',
    company: '',
    location: '',
    phone: '',
    summary: '',
    website: '',
    linkedin: '',
  });
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState('');

  const handleChange = (key) => (e) => {
    setForm((f) => ({ ...f, [key]: e.target.value }));
  };

  const submit = async (e) => {
    e.preventDefault();
    // Basic validation
    if (!form.name || !form.email || !form.password) {
      setStatus('Name, email and password are required');
      return;
    }
    setSaving(true);
    setStatus('Creating recruiter…');
    try {
      await createAdminRecruiter(form);
      setStatus('Recruiter created');
      // Redirect back to the users list after a short delay
      setTimeout(() => {
        navigate('/api/admin/users');
      }, 500);
    } catch (err) {
      console.error('Failed to create recruiter', err);
      setStatus(
        err?.response?.data?.message || err?.message || 'Failed to create recruiter',
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="container py-10 max-w-xl mx-auto">
      <h1 className="text-2xl md:text-3xl font-bold mb-4">Register Recruiter/Company</h1>
      <form className="card grid gap-4" onSubmit={submit}>
        <div>
          <label className="text-sm opacity-70">Name</label>
          <input
            type="text"
            value={form.name}
            onChange={handleChange('name')}
            required
            className="rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-4 py-2 w-full"
          />
        </div>
        <div>
          <label className="text-sm opacity-70">Email</label>
          <input
            type="email"
            value={form.email}
            onChange={handleChange('email')}
            required
            className="rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-4 py-2 w-full"
          />
        </div>
        <div>
          <label className="text-sm opacity-70">Password</label>
          <input
            type="password"
            value={form.password}
            onChange={handleChange('password')}
            required
            className="rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-4 py-2 w-full"
          />
        </div>
        <div>
          <label className="text-sm opacity-70">Company</label>
          <input
            type="text"
            value={form.company}
            onChange={handleChange('company')}
            placeholder="Company name"
            className="rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-4 py-2 w-full"
          />
        </div>
        <div>
          <label className="text-sm opacity-70">Location</label>
          <input
            type="text"
            value={form.location}
            onChange={handleChange('location')}
            placeholder="City, State"
            className="rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-4 py-2 w-full"
          />
        </div>
        <div>
          <label className="text-sm opacity-70">Phone</label>
          <input
            type="tel"
            value={form.phone}
            onChange={handleChange('phone')}
            placeholder="Phone number"
            className="rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-4 py-2 w-full"
          />
        </div>
        <div>
          <label className="text-sm opacity-70">Summary</label>
          <textarea
            value={form.summary}
            onChange={handleChange('summary')}
            rows={3}
            placeholder="Brief description about the company"
            className="rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-4 py-2 w-full"
          />
        </div>
        <div>
          <label className="text-sm opacity-70">Website</label>
          <input
            type="url"
            value={form.website}
            onChange={handleChange('website')}
            placeholder="https://"
            className="rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-4 py-2 w-full"
          />
        </div>
        <div>
          <label className="text-sm opacity-70">LinkedIn</label>
          <input
            type="url"
            value={form.linkedin}
            onChange={handleChange('linkedin')}
            placeholder="https://linkedin.com/in/…"
            className="rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-4 py-2 w-full"
          />
        </div>
        <button
          type="submit"
          disabled={saving}
          className="btn btn-primary mt-4"
        >
          {saving ? 'Saving…' : 'Create Recruiter'}
        </button>
        {status && <p className="mt-2 text-sm text-red-600 dark:text-red-400">{status}</p>}
      </form>
    </div>
  );
}