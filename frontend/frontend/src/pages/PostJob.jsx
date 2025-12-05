
import { useEffect, useMemo, useState } from 'react';
import api from '../services/api';
import { useAuth } from '../store/auth';
import { createJob, getRecruiterJobs } from '../services/jobs';
import { fetchSubscriptions } from '../services/subscriptions';
import { getRecruiter } from '../services/recruiters';
import { notifySuccess, notifyError } from '../utils/notify';

const FALLBACK_LOCATIONS = ['Remote'];
const JOB_TYPE_OPTIONS = ['full-time', 'part-time', 'internship', 'contract'];

const initialForm = {
  title: '',
  company: '',
  location: 'Remote',
  type: 'full-time',
  salaryMin: '',
  salaryMax: '',
  tags: '',
  description: '',
  skills: '',
  experience: '',
  domain: '',
  functionalArea: '',
  featured: false,
};

export default function PostJob() {
  const { user, token, role } = useAuth();

  const [form, setForm] = useState(initialForm);
  const [options, setOptions] = useState({
    titles: [],
    locations: [],
    domains: [],
    functionalAreas: [],
    skills: [],
    companies: [],
  });

  const [submitting, setSubmitting] = useState(false);
  const [hasFeaturedSub, setHasFeaturedSub] = useState(false);
  const [companyLocked, setCompanyLocked] = useState(false);
  const [errors, setErrors] = useState({});

  // --- Autocomplete UI states ---
  const [skillQuery, setSkillQuery] = useState('');
  const [showSkillList, setShowSkillList] = useState(false);
  const [domainQuery, setDomainQuery] = useState('');
  const [showDomainList, setShowDomainList] = useState(false);
  const [faQuery, setFaQuery] = useState('');
  const [showFaList, setShowFaList] = useState(false);

  const setSingleField = (field, val) => {
    setForm((f) => ({ ...f, [field]: val }));
  };

  const addSkill = (skill) => {
    const current = String(form.skills || '')
      .split(',')
      .map((x) => x.trim())
      .filter(Boolean);
    if (!current.includes(skill)) current.push(skill);
    setForm((f) => ({ ...f, skills: current.join(', ') }));
    setSkillQuery('');
    setShowSkillList(false);
  };


  // ---- Robust email getter ----
  const getEmailFromToken = (tok) => {
    try {
      if (!tok) return '';
      const base64Url = tok.split('.')[1];
      if (!base64Url) return '';
      const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
      const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
      const payload = JSON.parse(atob(padded));
      return payload?.email || payload?.user?.email || '';
    } catch {
      return '';
    }
  };

  const storedUser = (() => {
    try {
      return JSON.parse(localStorage.getItem('user') || 'null');
    } catch {
      return null;
    }
  })();

  const tokenLS =
    localStorage.getItem('token') ||
    localStorage.getItem('authToken');

  const email =
    user?.email ||
    storedUser?.email ||
    getEmailFromToken(token || tokenLS) ||
    '';

  console.log('Resolved recruiter email for PostJob:', email);

  // ---------- load lookups from admin-managed JSON ----------
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const { data } = await api.get('/lookups'); // => /api/lookups
        if (!alive) return;
        setOptions({
          titles: Array.isArray(data?.titles) ? data.titles : [],
          locations: Array.isArray(data?.locations) ? data.locations : [],
          domains: Array.isArray(data?.domains) ? data.domains : [],
          functionalAreas: Array.isArray(data?.functionalAreas) ? data.functionalAreas : [],
          skills: Array.isArray(data?.skills) ? data.skills : [],
          companies: Array.isArray(data?.companies) ? data.companies : [],
        });
      } catch (e) {
        console.error('Failed to load lookups', e);
        if (!alive) return;
        setOptions((prev) => ({ ...prev, locations: FALLBACK_LOCATIONS }));
      }
    })();
    return () => { alive = false; };
  }, []);

  // ---------- prefill company from recruiter profile ----------
  useEffect(() => {
    let alive = true;
    if (!email) return;

    (async () => {
      try {
        const recRaw = await getRecruiter(email);
        // Normalize various shapes: some APIs return { recruiter }, others return
        // { profile }, { user }, or the object itself. Prefer nested records first.
        const prof = recRaw?.profile || recRaw?.recruiter || recRaw?.user || recRaw || {};

        // Resolve company name from multiple possible fields on the profile or
        // nested objects. This handles `company`, `companyName`, `company_name`,
        // `organization`, `orgName`, and nested recruiter/user fields.
        let resolvedCompany =
          prof.companyName ||
          prof.company ||
          prof.company_name ||
          prof.organization ||
          prof.orgName ||
          (prof.recruiter?.companyName || prof.recruiter?.company) ||
          (prof.user?.companyName || prof.user?.company) ||
          '';

        let companyName = String(resolvedCompany).trim();

        // Fallback: if profile empty, use last posted job’s company
        if (!companyName) {
          try {
            const rJobs = await getRecruiterJobs(email);
            const first = Array.isArray(rJobs) ? rJobs[0] : null;
            companyName = String(first?.company || '').trim();
          } catch (_) {
            // ignore errors
          }
        }

        if (!alive) return;

        if (companyName) {
          // Update form state and lock the company field
          setForm((f) => ({ ...f, company: companyName }));
          setCompanyLocked(true);
          // ensure option list includes this company
          setOptions((o) =>
            o.companies?.includes(companyName)
              ? o
              : { ...o, companies: [companyName, ...(o.companies || [])] }
          );
        }
      } catch (e) {
        console.warn('Company prefill failed:', e);
      }
    })();

    return () => {
      alive = false;
    };
  }, [email]);

  // ---------- load recruiter subscriptions to decide featured eligibility ----------
  useEffect(() => {
    let alive = true;
    if (!email) return;
    (async () => {
      try {
        const subs = await fetchSubscriptions({ email });
        const active = (Array.isArray(subs) ? subs : []).filter((s) => {
          if (!s) return false;
          const statusOk = String(s.status || '').toLowerCase() === 'active';
          if (!statusOk) return false;
          try {
            const now = new Date();
            const start = s.startDate ? new Date(s.startDate) : null;
            const end = s.endDate ? new Date(s.endDate) : null;
            if (start && now < start) return false;
            if (end && now > end) return false;
          } catch (_) {}
          return true;
        });
        const featuredOk = active.some((s) => {
          const plan = String(s.plan || '').toLowerCase();
          return plan.includes('featured') || plan.includes('unlimited') || plan.includes('pro');
        });
        if (alive) setHasFeaturedSub(featuredOk);
      } catch (e) {
        console.warn('Failed to load subscriptions', e);
        if (alive) setHasFeaturedSub(false);
      }
    })();
    return () => { alive = false; };
  }, [email]);

  if (role !== 'recruiter') {
    return (
      <div className="container py-10">
        <h1 className="text-xl font-bold">403 — Not allowed</h1>
        <p>This page is only for recruiters.</p>
      </div>
    );
  }

  const validate = (f) => {
    const next = {};
    if (!String(f.title).trim()) next.title = 'Job title is required';
    if (!String(f.company).trim()) next.company = 'Company name is required';
    if (!String(f.description).trim()) next.description = 'Description is required';
    return next;
  };

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    setForm((prev) => ({ ...prev, [name]: type === 'checkbox' ? checked : value }));
  };

  const skillSuggestions = options.skills;
  const domainOptions = options.domains;
  const functionalAreaOptions = options.functionalAreas;
  const locationOptions = options.locations.length ? options.locations : FALLBACK_LOCATIONS;

  const handleSubmit = async (e) => {
    e.preventDefault();
    const v = validate(form);
    setErrors(v);
    if (Object.keys(v).length) return;

    setSubmitting(true);
    try {
      const payload = {
        ...form,
        featured: hasFeaturedSub ? form.featured : false,
        ownerEmail: email, // backend uses this if token missing
        skills: form.skills,
        tags: form.tags,
      };
      await createJob(payload, token);
      notifySuccess('Job posted successfully!');
      setForm((f) => ({
        ...initialForm,
        company: f.company || initialForm.company, // keep company prefilled
      }));
    } catch (err) {
      console.error('Post job error', err);
      notifyError(err?.response?.data?.message || err?.message || 'Failed to create job');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="container mx-auto py-10 max-w-3xl">
      <h1 className="text-2xl font-semibold mb-6">Post a Job</h1>

      <form onSubmit={handleSubmit} className="space-y-6 bg-white border rounded-xl p-6 shadow-sm">
        {/* Job basics */}
        <div className="grid grid-cols-1 gap-4">
          <div>
            <label className="block text-sm font-medium mb-1" htmlFor="title">
              Job Title <span className="text-red-500">*</span>
            </label>
            <input
              id="title"
              name="title"
              list="titleOptions"
              className="w-full border rounded px-3 py-2"
              value={form.title}
              onChange={handleChange}
              placeholder="e.g. Senior Frontend Engineer"
            />
            {errors.title && <p className="text-red-600 text-xs mt-1">{errors.title}</p>}
            <datalist id="titleOptions">
              {options.titles.map((v) => <option key={v} value={v} />)}
            </datalist>
          </div>

          <div>
            <label className="block text-sm font-medium mb-1" htmlFor="company">
              Company <span className="text-red-500">*</span>
            </label>
            <input
  id="company"
  name="company"
  list="companyOptions"
  value={form.company}
  onChange={handleChange}
  placeholder="Your company name"
  disabled={companyLocked}
  className={`w-full px-3 py-2 border rounded focus:outline-none focus:ring ${companyLocked ? 'bg-gray-100 cursor-not-allowed' : ''}`}
/>
{companyLocked && (
  <p className="text-xs text-gray-500 mt-1">Company is taken from your recruiter profile.</p>
)}
            {errors.company && <p className="text-red-600 text-xs mt-1">{errors.company}</p>}
            <datalist id="companyOptions">
              {options.companies.map((v) => <option key={v} value={v} />)}
            </datalist>
          </div>
        </div>

        {/* Location & Type */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium mb-1" htmlFor="location">
              Location
            </label>
            <select
              id="location"
              name="location"
              className="w-full border rounded px-3 py-2"
              value={form.location}
              onChange={handleChange}
            >
              {locationOptions.map((loc) => (
                <option key={loc} value={loc}>{loc}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium mb-1" htmlFor="type">
              Job Type
            </label>
            <select
              id="type"
              name="type"
              className="w-full border rounded px-3 py-2"
              value={form.type}
              onChange={handleChange}
            >
              {JOB_TYPE_OPTIONS.map((t) => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>
          </div>
        </div>

        {/* Salary & Experience */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-sm font-medium mb-1" htmlFor="salaryMin">
              Min Salary (per year)
            </label>
            <input
              id="salaryMin"
              name="salaryMin"
              type="number"
              className="w-full border rounded px-3 py-2"
              value={form.salaryMin}
              onChange={handleChange}
              placeholder="e.g. 500000"
            />
          </div>

          <div>
            <label className="block text-sm font-medium mb-1" htmlFor="salaryMax">
              Max Salary (per year)
            </label>
            <input
              id="salaryMax"
              name="salaryMax"
              type="number"
              className="w-full border rounded px-3 py-2"
              value={form.salaryMax}
              onChange={handleChange}
              placeholder="e.g. 1200000"
            />
          </div>

          <div>
            <label className="block text-sm font-medium mb-1" htmlFor="experience">
              Experience
            </label>
            <input
              id="experience"
              name="experience"
              className="w-full border rounded px-3 py-2"
              value={form.experience}
              onChange={handleChange}
              placeholder="e.g. 3–5 years"
            />
          </div>
        </div>

        {/* Domain & Functional Area */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="relative">
            <label className="block text-sm font-medium mb-1" htmlFor="domain">
              Domain
            </label>
            <input
              id="domain"
              name="domain"
              className="w-full border rounded px-3 py-2"
              value={domainQuery || form.domain}
              onChange={(e) => {
                setDomainQuery(e.target.value);
                setShowDomainList(true);
                setSingleField('domain', e.target.value);
              }}
              onFocus={() => setShowDomainList(true)}
              placeholder="Type to search domain..."
              autoComplete="off"
            />
            {showDomainList && domainOptions.length > 0 && (
              <div className="pj-autolist">
                {domainOptions
                  .filter((d) => d.toLowerCase().includes((domainQuery || '').toLowerCase()))
                  .slice(0, 25)
                  .map((d) => (
                    <div
                      key={d}
                      className="pj-autoitem"
                      onMouseDown={() => {
                        setSingleField('domain', d);
                        setDomainQuery(d);
                        setShowDomainList(false);
                      }}
                    >
                      {d}
                    </div>
                  ))}
              </div>
            )}
          </div>

          <div className="relative">
            <label className="block text-sm font-medium mb-1" htmlFor="functionalArea">
              Functional Area
            </label>
            <input
              id="functionalArea"
              name="functionalArea"
              className="w-full border rounded px-3 py-2"
              value={faQuery || form.functionalArea}
              onChange={(e) => {
                setFaQuery(e.target.value);
                setShowFaList(true);
                setSingleField('functionalArea', e.target.value);
              }}
              onFocus={() => setShowFaList(true)}
              placeholder="Type to search functional area..."
              autoComplete="off"
            />
            {showFaList && functionalAreaOptions.length > 0 && (
              <div className="pj-autolist">
                {functionalAreaOptions
                  .filter((fa) => fa.toLowerCase().includes((faQuery || '').toLowerCase()))
                  .slice(0, 25)
                  .map((fa) => (
                    <div
                      key={fa}
                      className="pj-autoitem"
                      onMouseDown={() => {
                        setSingleField('functionalArea', fa);
                        setFaQuery(fa);
                        setShowFaList(false);
                      }}
                    >
                      {fa}
                    </div>
                  ))}
              </div>
            )}
          </div>
        </div>

        {/* Skills & Tags */}{/* Skills & Tags */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium mb-1" htmlFor="skills">
              Skills (comma separated)
            </label>
            <div className="relative">
              <input
                id="skills"
                name="skills"
                className="w-full border rounded px-3 py-2"
                value={form.skills}
                onChange={(e) => setForm((f) => ({ ...f, skills: e.target.value }))}
                onFocus={() => setShowSkillList(true)}
                placeholder={skillSuggestions.length ? `e.g. ${skillSuggestions.slice(0,3).join(', ')}` : 'Type to search skills...'}
                autoComplete="off"
              />

              {showSkillList && skillSuggestions.length > 0 && (
                <div className="pj-autolist">
                  {skillSuggestions
                    .filter((s) => s.toLowerCase().includes((form.skills.split(',').pop() || '').trim().toLowerCase()))
                    .slice(0, 30)
                    .map((s) => (
                      <div
                        key={s}
                        className="pj-autoitem"
                        onMouseDown={() => addSkill(s)}
                      >
                        {s}
                      </div>
                    ))}
                </div>
              )}
            </div>
            {skillSuggestions.length > 0 && (
              <p className="mt-1 text-xs text-zinc-500">
                Suggested skills: {skillSuggestions.slice(0, 8).join(', ')}
              </p>
            )}
          </div>

          <div>
            <label className="block text-sm font-medium mb-1" htmlFor="tags">
              Tags (comma separated)
            </label>
            <input
              id="tags"
              name="tags"
              className="w-full border rounded px-3 py-2"
              value={form.tags}
              onChange={handleChange}
              placeholder="e.g. remote, urgent, product"
            />
          </div>
        </div>

        {/* Description */}
        <div>
          <label className="block text-sm font-medium mb-1" htmlFor="description">
            Job Description <span className="text-red-500">*</span>
          </label>
          <textarea
            id="description"
            name="description"
            className="w-full border rounded px-3 py-2 h-40"
            value={form.description}
            onChange={handleChange}
            placeholder="Describe responsibilities, requirements, and anything important for candidates."
          />
          {errors.description && <p className="text-red-600 text-xs mt-1">{errors.description}</p>}
        </div>

        {/* Featured toggle & submit */}
        <div className="flex items-center justify-between gap-4 pt-2 border-t">
          <label className="inline-flex items-center gap-2">
            <input
              id="featured"
              name="featured"
              type="checkbox"
              checked={form.featured}
              onChange={handleChange}
              className="h-4 w-4"
            />
            <span className="text-sm">Feature this job (optional)</span>
          </label>

          <button
            type="submit"
            disabled={submitting}
            className="px-4 py-2 rounded bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-60 disabled:cursor-not-allowed"
          >
            {submitting ? 'Posting…' : 'Create Job'}
          </button>
        </div>
      </form>
    </div>
  );
}