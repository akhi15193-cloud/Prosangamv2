import { notifySuccess, notifyError, notifyInfo } from '../utils/notify';
import { useState, useEffect } from 'react';
import api from '../services/api';
import { useAuth } from '../store/auth';
import SearchableSelect from '../components/SearchableSelect.jsx';
import { createAdminJob, getAdminList } from '../services/admin';
import { fetchCompanies, createCompany } from '../services/companies';

/**
 * AdminPostJob
 *
 * Allows an admin to post a job on behalf of any recruiter. The admin must
 * supply the recruiter's email along with the standard job details. A minimal
 * copy of the recruiter job posting form is used here, with a searchable
 * select for locations and standard dropdowns for other fields.
 */
export default function AdminPostJob() {
  const { role } = useAuth();
  const [recruiters, setRecruiters] = useState([]);
  const [companies, setCompanies] = useState([]);
  const [newCompany, setNewCompany] = useState('');
  const [created, setCreated] = useState(null);
  const [form, setForm] = useState({
    ownerEmail: '',
    title: '',
    company: '',
    location: '',
    type: 'Full-time',
    salaryMin: 0,
    salaryMax: 100,
    tags: '',
    description: '',
    skills: [],
    experience: '',
    domain: '',
    functionalArea: '',
    featured: false,
  });

  // Predefined lists for job types and experience bands
  const JOB_TYPE_OPTIONS = ['Full-time', 'Part-time', 'Internship', 'Contract', 'Temporary', 'Freelance', 'Remote'];
  const EXPERIENCE = [
    '0-1 years',
    '1-3 years',
    '3-5 years',
    '5-8 years',
    '8-12 years',
    '12+ years',
  ];

  // Admin-managed lookups (locations, domains, functional areas, skills)
  const [lookups, setLookups] = useState({
    locations: [],
    domains: [],
    functionalAreas: [],
    skills: [],
  });

  // Load admin-managed lookups for dropdowns (shared with recruiter form)
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const { data } = await api.get('/lookups');
        if (!alive) return;
        setLookups({
          locations: Array.isArray(data?.locations) ? data.locations : [],
          domains: Array.isArray(data?.domains) ? data.domains : [],
          functionalAreas: Array.isArray(data?.functionalAreas) ? data.functionalAreas : [],
          skills: Array.isArray(data?.skills) ? data.skills : [],
        });
      } catch (err) {
        console.error('Failed to load lookups for AdminPostJob', err);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    // Load recruiters for convenience (optional). We'll fetch minimal data: name and email.
    async function loadRecruiters() {
      try {
        const recs = await getAdminList('recruiters');
        setRecruiters(Array.isArray(recs) ? recs : []);
      } catch (err) {
        console.error('Failed to load recruiters', err);
      }
    }
    // Load companies from existing recruiter profiles so the admin can pick one
    async function loadCompanies() {
      try {
        const list = await fetchCompanies();
        setCompanies(Array.isArray(list) ? list : []);
      } catch (err) {
        console.error('Failed to load companies', err);
      }
    }
    if (role === 'admin') loadRecruiters();
    if (role === 'admin') loadCompanies();
  }, [role]);

  // Handler for adding a new company. Calls the admin companies API and
  // updates local state on success. Clears the input afterwards.
  const addCompany = async () => {
    const name = newCompany.trim();
    if (!name) return;
    try {
      const { name: added } = await createCompany(name);
      // Append to the companies list if it doesn't already exist
      setCompanies((prev) => (prev.includes(added) ? prev : [...prev, added]));
      setNewCompany('');
      notifyInfo('Company added');
    } catch (err) {
      console.error('Failed to add company', err);
      notifyInfo('Could not add company');
    }
  };

  if (role !== 'admin') {
    return (
      <div className="container py-10">
        <h1 className="text-xl font-bold">403 — Not allowed</h1>
        <p className="mt-2">This page is only for admin users.</p>
      </div>
    );
  }

  const updateField = (key) => (e) => {
    const value = e.target.value;
    setForm((f) => ({ ...f, [key]: value }));
  };
  const updateSkills = (e) => {
    const options = Array.from(e.target.options);
    const selected = options.filter((o) => o.selected).map((o) => o.value);
    setForm((f) => ({ ...f, skills: selected }));
  };

  const submit = async (e) => {
    e.preventDefault();
    // Validate required fields
    if (!form.ownerEmail || !form.title || !form.company) {
      notifyInfo('Recruiter email, title and company are required');
      return;
    }
    // Normalize salary range and tags
    let minVal = parseInt(form.salaryMin) || 0;
    let maxVal = parseInt(form.salaryMax) || 0;
    if (minVal > maxVal) {
      const tmp = minVal;
      minVal = maxVal;
      maxVal = tmp;
    }
    const payload = {
      ownerEmail: form.ownerEmail,
      title: form.title,
      company: form.company,
      location: form.location,
      type: form.type,
      salaryMin: minVal,
      salaryMax: maxVal,
      tags: form.tags
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      description: form.description,
      skills: form.skills,
      experience: form.experience,
      domain: form.domain,
      functionalArea: form.functionalArea,
      featured: form.featured,
    };
    try {
      const job = await createAdminJob(payload);
      setCreated(job);
      setForm({
        ownerEmail: '',
        title: '',
        company: '',
        location: '',
        type: 'Full-time',
        salaryMin: 0,
        salaryMax: 100,
        tags: '',
        description: '',
        skills: [],
        experience: '',
        domain: '',
        functionalArea: '',
        featured: false,
      });
      notifyInfo('Job created');
    } catch (err) {
      console.error('Failed to create job', err);
      notifyInfo('Failed to create job');
    }
  };

  return (
    <div className="container py-10 max-w-2xl">
      <h1 className="text-2xl md:text-3xl font-bold mb-4">Post a Job as Admin</h1>
      <form className="card grid gap-4" onSubmit={submit}>
        {/* Recruiter email */}
        <div>
          <label className="block mb-1 font-medium">Recruiter Email</label>
          <input
            required
            value={form.ownerEmail}
            onChange={updateField('ownerEmail')}
            list="recruiter-emails"
            placeholder="Select or enter recruiter email"
            className="w-full rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-4 py-2"
          />
          {/* Provide a datalist of recruiter emails for convenience */}
          <datalist id="recruiter-emails">
            {recruiters.map((rec) => (
              <option key={rec.email} value={rec.email}>
                {rec.name || rec.email}
              </option>
            ))}
          </datalist>
        </div>
        {/* Job title and company */}
        <input
          required
          value={form.title}
          onChange={updateField('title')}
          placeholder="Title"
          className="rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-4 py-2"
        />
        {/* Company name. Use a datalist to provide suggestions from existing companies. */}
        <input
          required
          value={form.company}
          onChange={updateField('company')}
          placeholder="Company"
          list="company-list"
          className="rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-4 py-2"
        />
        <datalist id="company-list">
          {companies.map((c) => (
            <option key={c} value={c} />
          ))}
        </datalist>
        {/* Allow admins to add a new company to the list. The input is
          separate from the job form so that adding a company doesn’t
          inadvertently change the job’s company field. */}
        <div className="mt-2 flex gap-2 items-center">
          <input
            type="text"
            value={newCompany}
            onChange={(e) => setNewCompany(e.target.value)}
            placeholder="Add new company"
            className="flex-1 rounded-md border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2 py-1"
          />
          <button
            type="button"
            onClick={addCompany}
            className="btn btn-secondary whitespace-nowrap"
          >
            Add Company
          </button>
        </div>
        {/* Location */}
        <div>
          <label className="block mb-1 font-medium">Location</label>
          <SearchableSelect
            options={lookups.locations}
            value={form.location}
            onChange={(v) => setForm((f) => ({ ...f, location: v }))}
            placeholder="Type to search…"
          />
        </div>
        {/* Job type */}
        <div>
          <label className="block mb-1 font-medium">Job Type</label>
          <select
            value={form.type}
            onChange={updateField('type')}
            className="w-full rounded-md border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2 py-1"
          >
            {JOB_TYPE_OPTIONS.map((opt) => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
          </select>
        </div>
        {/* Salary range (in Lakhs). Min between 0–50; Max between 1–100 */}
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="block mb-1 font-medium">Salary Min (L)</label>
            <input
              type="number"
              min="0"
              max="50"
              step="1"
              value={form.salaryMin}
              onChange={updateField('salaryMin')}
              className="w-full rounded-md border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2 py-1"
            />
          </div>
          <div>
            <label className="block mb-1 font-medium">Salary Max (L)</label>
            <input
              type="number"
              min="1"
              max="100"
              step="1"
              value={form.salaryMax}
              onChange={updateField('salaryMax')}
              className="w-full rounded-md border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2 py-1"
            />
          </div>
        </div>
        {/* Tags */}
        <input
          value={form.tags}
          onChange={updateField('tags')}
          placeholder="Tags (comma separated)"
          className="rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-4 py-2"
        />
        {/* Description */}
        <textarea
          value={form.description}
          onChange={updateField('description')}
          placeholder="Description"
          rows={4}
          className="rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-4 py-2"
        />
        {/* Skills */}
        <div>
          <label className="block mb-1 font-medium">Skills</label>
          <select
            multiple
            value={form.skills}
            onChange={updateSkills}
            className="w-full rounded-md border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2 py-1"
          >
            {lookups.skills.map((sk) => (
              <option key={sk} value={sk}>
                {sk}
              </option>
            ))}
          </select>
        </div>
        {/* Experience */}
        <div>
          <label className="block mb-1 font-medium">Experience</label>
          <select
            value={form.experience}
            onChange={updateField('experience')}
            className="w-full rounded-md border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2 py-1"
          >
            <option value="">Select</option>
            {EXPERIENCE.map((exp) => (
              <option key={exp} value={exp}>
                {exp}
              </option>
            ))}
          </select>
        </div>
        {/* Domain */}
        <div>
          <label className="block mb-1 font-medium">Domain</label>
          <select
            value={form.domain}
            onChange={updateField('domain')}
            className="w-full rounded-md border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2 py-1"
          >
            <option value="">Select</option>
            {lookups.domains.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
        </div>
        {/* Functional Area */}
        <div>
          <label className="block mb-1 font-medium">Functional Area</label>
          <select
            value={form.functionalArea}
            onChange={updateField('functionalArea')}
            className="w-full rounded-md border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2 py-1"
          >
            <option value="">Select</option>
            {lookups.functionalAreas.map((fa) => (
              <option key={fa} value={fa}>
                {fa}
              </option>
            ))}
          </select>
        </div>

        {/* Featured toggle */}
        <div className="flex items-center mt-2">
          <input
            id="featured"
            type="checkbox"
            checked={form.featured}
            onChange={(e) => setForm((f) => ({ ...f, featured: e.target.checked }))}
            className="mr-2"
          />
          <label htmlFor="featured" className="font-medium">
            Featured Job
          </label>
        </div>
        <button
          type="submit"
          className="btn btn-primary mt-4"
        >
          Post Job
        </button>
      </form>
      {created && (
        <div className="mt-6 p-4 border border-green-400 bg-green-50 dark:bg-green-900 rounded-md">
          <p className="font-medium">Job created successfully!</p>
          <p className="text-sm">ID: {created.id}</p>
        </div>
      )}
    </div>
  );
}