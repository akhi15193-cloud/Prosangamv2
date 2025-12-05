import { notifySuccess, notifyError, notifyInfo } from '../utils/notify';
import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useAuth } from '../store/auth';
import api from '../services/api';
import SearchableSelect from '../components/SearchableSelect.jsx';
import SearchableMultiSelect from '../components/SearchableMultiSelect.jsx';
import { updateJob } from '../services/jobs';

/**
 * EditJob
 *
 * Allows a recruiter to edit an existing job posting. Loads the job data
 * from the backend, prepopulates a form with the details, and submits
 * updates via the PUT /jobs/:id endpoint. Only the owner (or an admin)
 * may edit the job. After a successful update, the user is redirected
 * back to the job detail page.
 */
export default function EditJob() {
  const { id } = useParams();
  const navigate = useNavigate();
  // Pull user, role and token from the auth store.  The token is persisted
  // alongside the user in localStorage via the auth store, so reading it
  // directly from the store ensures we always have the latest value.  Prior
  // implementation read from `localStorage.getItem('token')`, but the token
  // is stored under the `auth` key which caused it to be `null` and
  // resulted in 401 errors when calling protected endpoints.
  const { user, role, token } = useAuth();
  const [loading, setLoading] = useState(true);
  const [job, setJob] = useState(null);
  const [form, setForm] = useState({
    title: '',
    company: '',
    location: '',
    type: 'Full-time',
    salaryMin: 0,
    salaryMax: 0,
    tags: '',
    description: '',
    skills: [],
    experience: '',
    domain: '',
    functionalArea: '',
    featured: false,
  });

  // Options for selects (duplicate of PostJob constants for convenience)
  const LOCATIONS = [
    'Bengaluru',
    'Delhi',
    'Mumbai',
    'Chennai',
    'Hyderabad',
    'Pune',
    'Kolkata',
    'Gurgaon',
    'Noida',
    'Ahmedabad',
    'Jaipur',
    'Lucknow',
    'Chandigarh',
    'Indore',
    'Nagpur',
    'Coimbatore',
    'Kochi',
    'Remote',
    'Other',
  ];
  const SKILLS = [
    'JavaScript',
    'TypeScript',
    'Python',
    'Java',
    'C++',
    'C#',
    'Go',
    'Swift',
    'Rust',
    'PHP',
    'Ruby',
    'React',
    'Next.js',
    'Vue.js',
    'Angular',
    'React Native',
    'Flutter',
    'HTML',
    'CSS',
    'SASS',
    'Tailwind',
    'Node.js',
    'Express',
    'Spring Boot',
    'Django',
    'GraphQL',
    'SQL',
    'PostgreSQL',
    'MySQL',
    'MongoDB',
    'NoSQL',
    'Firebase',
    'Redis',
    'AWS',
    'Azure',
    'GCP',
    'Docker',
    'Kubernetes',
    'Terraform',
    'CI/CD',
    'Linux',
    'Machine Learning',
    'Artificial Intelligence',
    'Data Science',
    'Data Analytics',
    'Data Engineering',
    'Big Data',
    'Cybersecurity',
    'Blockchain',
    'UI Design',
    'UX Design',
    'Motion Design',
    'Graphic Design',
    'Video Editing',
    'Photography',
    'Project Management',
    'Product Management',
    'Business Analysis',
    'Quality Assurance',
    'Sales',
    'Marketing',
    'Human Resources',
    'Finance',
    'Operations',
    'Supply Chain',
    'Customer Support',
    'Legal',
    'Content Writing',
    'Content Strategy',
    'Social Media',
    'DevOps',
    'SysAdmin',
    'IT Support',
  ];
  const EXPERIENCE = ['0-1 years', '1-3 years', '3-5 years', '5-8 years', '8+ years'];
  const DOMAINS = [
    'Software Development',
    'Data Science',
    'Product Management',
    'Marketing',
    'Design',
    'Sales',
    'Human Resources',
    'Finance',
    'IT',
    'Operations',
  ];
  const FUNCTIONAL_AREAS = [
    'Development',
    'Testing',
    'DevOps',
    'Research',
    'Management',
    'Operations',
    'Support',
    'Quality Assurance',
    'Consulting',
    'Other',
  ];

  useEffect(() => {
    // Fetch the job details
    async function loadJob() {
      try {
        const { data } = await api.get(`jobs/${id}`);
        setJob(data);
        // Prefill form values from job
        setForm({
          title: data.title || '',
          company: data.company || '',
          location: data.location || LOCATIONS[0],
          type: data.type || 'Full-time',
          salaryMin: data.salaryMin ?? 0,
          salaryMax: data.salaryMax ?? 0,
          tags: Array.isArray(data.tags) ? data.tags.join(', ') : '',
          description: data.description || '',
          skills: Array.isArray(data.skills) ? data.skills : [],
          experience: data.experience || '',
          domain: data.domain || '',
          functionalArea: data.functionalArea || '',
          featured: !!data.featured,
        });
      } catch (err) {
        console.error('Failed to load job for editing', err);
      } finally {
        setLoading(false);
      }
    }
    loadJob();
  }, [id]);

  // If user is not a recruiter or not the owner, show 403
  if (role !== 'recruiter') {
    return (
      <div className="container py-10">
        <h1 className="text-xl font-bold">403 — Not allowed</h1>
        <p>This page is only for recruiters.</p>
      </div>
    );
  }

  if (!loading && job) {
    const email = (user?.email || '').toLowerCase();
    if (job.ownerEmail && job.ownerEmail.toLowerCase() !== email) {
      return (
        <div className="container py-10">
          <h1 className="text-xl font-bold">403 — Forbidden</h1>
          <p>You are not the owner of this job.</p>
        </div>
      );
    }
  }

  const updateField = (key) => (e) => {
    const value = e.target.value;
    setForm((f) => ({ ...f, [key]: value }));
  };
  const updateCheckbox = (key) => (e) => {
    const checked = e.target.checked;
    setForm((f) => ({ ...f, [key]: checked }));
  };
  const updateSkills = (vals) => {
    setForm((f) => ({ ...f, skills: vals }));
  };

  const submit = async (e) => {
    e.preventDefault();
    // Prepare updated payload
    let minVal = parseInt(form.salaryMin) || 0;
    let maxVal = parseInt(form.salaryMax) || 0;
    if (minVal > maxVal) {
      const tmp = minVal;
      minVal = maxVal;
      maxVal = tmp;
    }
    const payload = {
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
      // If recruiter toggled the featured flag on but the existing job was not
      // previously featured, attempt to purchase a Featured Listing subscription.
      if (job && !job.featured && form.featured) {
        try {
          const { createSubscription } = await import('../services/subscriptions');
          await createSubscription({
            email: user.email,
            plan: 'Featured Listing',
            price: 29,
            features: ['Featured job'],
            durationMonths: 1,
          });
        } catch (e) {
          console.error('Failed to create featured listing subscription', e);
          // Do not block updating the job if subscription fails
        }
      }
      await updateJob(id, payload, token);
      notifyInfo('Job updated successfully');
      // Redirect back to job details
      navigate(`/jobs/${id}`);
    } catch (err) {
      console.error('Failed to update job', err);
      notifyInfo('Failed to update job');
    }
  };

  if (loading) {
    return (
      <div className="container py-10">
        <p>Loading…</p>
      </div>
    );
  }
  if (!job) {
    return (
      <div className="container py-10">
        <p>Job not found.</p>
      </div>
    );
  }

  return (
    <div className="container py-10 max-w-2xl">
      <h1 className="text-2xl md:text-3xl font-bold mb-4">Edit Job</h1>
      <form className="card grid gap-4" onSubmit={submit}>
        <input
          required
          value={form.title}
          onChange={updateField('title')}
          placeholder="Title"
          className="rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-4 py-2"
        />
        <input
          required
          value={form.company}
          onChange={updateField('company')}
          placeholder="Company"
          className="rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-4 py-2"
        />
        <label className="block mb-1 font-medium">Location</label>
        <SearchableSelect
          options={LOCATIONS}
          value={form.location}
          onChange={(v) => setForm((f) => ({ ...f, location: v }))}
          placeholder="Type to search…"
        />
        <label className="block mb-1 font-medium">Job Type</label>
        <SearchableSelect
          options={['Full-time', 'Part-time', 'Internship', 'Contract', 'Remote']}
          value={form.type}
          onChange={(v) => setForm((f) => ({ ...f, type: v }))}
          placeholder="Type to search…"
        />
        <label className="text-sm opacity-70">Salary Range (Min - Max in Lakhs)</label>
        <div className="flex gap-4">
          <input
            type="number"
            min="0"
            max="50"
            step="1"
            value={form.salaryMin}
            onChange={updateField('salaryMin')}
            className="flex-1 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-4 py-2"
          />
          <input
            type="number"
            min="1"
            max="100"
            step="1"
            value={form.salaryMax}
            onChange={updateField('salaryMax')}
            className="flex-1 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-4 py-2"
          />
        </div>
        <input
          value={form.tags}
          onChange={updateField('tags')}
          placeholder="Tags (comma separated)"
          className="rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-4 py-2"
        />
        <label className="text-sm opacity-70">Skills</label>
        <SearchableMultiSelect
          options={SKILLS}
          value={form.skills}
          onChange={updateSkills}
          placeholder="Select required skills…"
        />
        <label className="text-sm opacity-70">Experience</label>
        <select
          value={form.experience}
          onChange={updateField('experience')}
          className="rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-4 py-2"
        >
          <option value="">Select experience</option>
          {EXPERIENCE.map((exp) => (
            <option key={exp} value={exp}>
              {exp}
            </option>
          ))}
        </select>
        <label className="text-sm opacity-70">Domain</label>
        <select
          value={form.domain}
          onChange={updateField('domain')}
          className="rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-4 py-2"
        >
          <option value="">Select domain</option>
          {DOMAINS.map((d) => (
            <option key={d} value={d}>
              {d}
            </option>
          ))}
        </select>
        <label className="text-sm opacity-70">Functional Area</label>
        <select
          value={form.functionalArea}
          onChange={updateField('functionalArea')}
          className="rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-4 py-2"
        >
          <option value="">Select functional area</option>
          {FUNCTIONAL_AREAS.map((fa) => (
            <option key={fa} value={fa}>
              {fa}
            </option>
          ))}
        </select>
        <textarea
          value={form.description}
          onChange={updateField('description')}
          placeholder="Description"
          rows={6}
          className="rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-4 py-2"
        />
        <div className="flex items-center gap-2">
          <input
            id="featureJob"
            type="checkbox"
            checked={form.featured}
            onChange={updateCheckbox('featured')}
          />
          <label htmlFor="featureJob">Feature this job</label>
        </div>
        <button type="submit" className="btn btn-primary mt-2">
          Update Job
        </button>
      </form>
    </div>
  );
}