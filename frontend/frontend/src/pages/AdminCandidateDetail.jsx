import { notifySuccess, notifyError, notifyInfo } from '../utils/notify';
import { useEffect, useState } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../store/auth';
import {
  getAdminCandidate,
  updateAdminCandidate,
  deleteAdminCandidate,
} from '../services/admin';
import { fetchSkills } from '../services/skills';
import SearchableMultiSelect from '../components/SearchableMultiSelect';

/**
 * AdminCandidateDetail
 *
 * Provides a detailed view of a single candidate for administrators. Displays
 * candidate metadata, a list of their projects and applications, and allows
 * admins to edit or remove the candidate. Skills can be edited via a
 * searchable multi-select populated by the global skills list. Deletion
 * removes the candidate and all associated applications.
 */
export default function AdminCandidateDetail() {
  const { email } = useParams();
  const navigate = useNavigate();
  const { role } = useAuth();
  const [candidate, setCandidate] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  // Form state mirrors candidate fields that can be edited
  const [form, setForm] = useState({
    name: '',
    headline: '',
    location: '',
    skills: [],
    yearsExperience: '',
    education: '',
    summary: '',
    links: { portfolio: '', linkedin: '', github: '' },
  });
  // Available skills for the skills multi-select
  const [skillOptions, setSkillOptions] = useState([]);

  useEffect(() => {
    // Only admins can access this page
    if (role !== 'admin') return;
    let alive = true;
    async function load() {
      try {
        setLoading(true);
        // Fetch candidate details
        // Pass the raw email value; getAdminCandidate will encode it internally.
        const data = await getAdminCandidate(email);
        if (!alive) return;
        setCandidate(data);
        // Initialise form with candidate values
        setForm({
          name: data.name || '',
          headline: data.headline || '',
          location: data.location || '',
          skills: Array.isArray(data.skills) ? data.skills : [],
          yearsExperience: data.yearsExperience || '',
          education: data.education || '',
          summary: data.summary || '',
          links: {
            portfolio: data.links?.portfolio || '',
            linkedin: data.links?.linkedin || '',
            github: data.links?.github || '',
          },
        });
        // Fetch global skills list for dropdown
        const skills = await fetchSkills();
        const opts = [];
        if (Array.isArray(skills.tech)) opts.push(...skills.tech);
        if (Array.isArray(skills.nonTech)) opts.push(...skills.nonTech);
        // Remove duplicates and sort
        const unique = [...new Set(opts)].sort((a, b) => a.localeCompare(b));
        if (alive) setSkillOptions(unique);
      } catch (e) {
        console.error('Failed to load candidate', e);
        if (alive) setError('Unable to load candidate');
      } finally {
        if (alive) setLoading(false);
      }
    }
    load();
    return () => {
      alive = false;
    };
  }, [email, role]);

  // Handlers for form inputs
  const handleChange = (field, value) => {
    setForm((prev) => ({ ...prev, [field]: value }));
  };
  const handleLinkChange = (field, value) => {
    setForm((prev) => ({ ...prev, links: { ...prev.links, [field]: value } }));
  };

  // Save candidate updates
  const saveCandidate = async () => {
    try {
      const payload = {
        name: form.name,
        headline: form.headline,
        location: form.location,
        skills: form.skills,
        yearsExperience: form.yearsExperience,
        education: form.education,
        summary: form.summary,
        links: form.links,
      };
      const updated = await updateAdminCandidate(email, payload);
      setCandidate((prev) => ({ ...prev, ...updated }));
      notifyInfo('Candidate updated');
    } catch (e) {
      console.error('Failed to update candidate', e);
      notifyInfo('Could not update candidate');
    }
  };

  // Delete candidate and redirect back to list
  const removeCandidate = async () => {
    const confirm = window.confirm('Are you sure you want to delete this candidate? This will remove all associated applications.');
    if (!confirm) return;
    try {
      await deleteAdminCandidate(email);
      notifyInfo('Candidate deleted');
      navigate('/api/admin/list/candidates');
    } catch (e) {
      console.error('Failed to delete candidate', e);
      notifyInfo('Could not delete candidate');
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

  if (loading) {
    return (
      <div className="container py-10">
        <p>Loading candidate details…</p>
      </div>
    );
  }
  if (error || !candidate) {
    return (
      <div className="container py-10">
        <p className="text-red-600">{error || 'Candidate not found'}</p>
      </div>
    );
  }

  return (
    <div className="container py-10 space-y-8">
      <div>
        <h1 className="text-2xl md:text-3xl font-bold">Candidate Details</h1>
        <p className="mt-1 text-sm opacity-70">
          View and edit candidate information. Delete to remove candidate and their applications.
        </p>
      </div>
      <div className="grid md:grid-cols-2 gap-8">
        {/* Left column: editable form */}
        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium mb-1">Name</label>
            <input
              type="text"
              value={form.name}
              onChange={(e) => handleChange('name', e.target.value)}
              className="w-full border rounded px-3 py-2"
            />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Headline</label>
            <input
              type="text"
              value={form.headline}
              onChange={(e) => handleChange('headline', e.target.value)}
              className="w-full border rounded px-3 py-2"
            />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Location</label>
            <input
              type="text"
              value={form.location}
              onChange={(e) => handleChange('location', e.target.value)}
              className="w-full border rounded px-3 py-2"
            />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Skills</label>
            <SearchableMultiSelect
              options={skillOptions}
              value={form.skills}
              onChange={(val) => handleChange('skills', val)}
              placeholder="Search skills…"
            />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Years of Experience</label>
            <input
              type="number"
              min="0"
              max="50"
              value={form.yearsExperience}
              onChange={(e) => handleChange('yearsExperience', e.target.value)}
              className="w-full border rounded px-3 py-2"
            />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Education</label>
            <input
              type="text"
              value={form.education}
              onChange={(e) => handleChange('education', e.target.value)}
              className="w-full border rounded px-3 py-2"
            />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Summary</label>
            <textarea
              value={form.summary}
              onChange={(e) => handleChange('summary', e.target.value)}
              className="w-full border rounded px-3 py-2"
              rows={4}
            />
          </div>
          {/* Links */}
          <div>
            <label className="block text-sm font-medium mb-1">Portfolio URL</label>
            <input
              type="text"
              value={form.links.portfolio}
              onChange={(e) => handleLinkChange('portfolio', e.target.value)}
              className="w-full border rounded px-3 py-2"
            />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">LinkedIn URL</label>
            <input
              type="text"
              value={form.links.linkedin}
              onChange={(e) => handleLinkChange('linkedin', e.target.value)}
              className="w-full border rounded px-3 py-2"
            />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">GitHub URL</label>
            <input
              type="text"
              value={form.links.github}
              onChange={(e) => handleLinkChange('github', e.target.value)}
              className="w-full border rounded px-3 py-2"
            />
          </div>
          <div className="flex gap-4 mt-4">
            <button className="btn btn-primary" onClick={saveCandidate}>Save Changes</button>
            <button className="btn btn-outline" onClick={removeCandidate}>Delete Candidate</button>
          </div>
        </div>
        {/* Right column: information overview */}
        <div className="space-y-6">
          <div className="p-4 border rounded shadow-sm">
            <h2 className="font-semibold mb-2">Overview</h2>
            <p><strong>Email:</strong> {candidate.email || '-'}</p>
            <p><strong>Active:</strong> {candidate.isActive !== false ? 'Yes' : 'No'}</p>
            <p><strong>Location:</strong> {candidate.location || '-'}</p>
            <p><strong>Years of Experience:</strong> {candidate.yearsExperience || '-'}</p>
            <p><strong>Education:</strong> {candidate.education || '-'}</p>
            <p><strong>Skills:</strong> {(candidate.skills || []).join(', ') || '-'}</p>
            <p><strong>Applications:</strong> {candidate.numApplications || 0}</p>
            <p><strong>Projects:</strong> {candidate.numProjects || 0}</p>
          </div>
          {/* Projects list */}
          {Array.isArray(candidate.projects) && candidate.projects.length > 0 && (
            <div className="p-4 border rounded shadow-sm">
              <h2 className="font-semibold mb-2">Projects</h2>
              <ul className="list-disc list-inside space-y-2">
                {candidate.projects.map((p) => (
                  <li key={p._id || p.id || p.title}>
                    <Link to={`/projects/${p._id || p.id}`} className="underline text-blue-600 dark:text-blue-400">
                      {p.title}
                    </Link>
                    {p.tech && p.tech.length > 0 && (
                      <span className="ml-2 text-xs opacity-70">[{p.tech.join(', ')}]</span>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {/* Applications list */}
          {Array.isArray(candidate.applications) && candidate.applications.length > 0 && (
            <div className="p-4 border rounded shadow-sm overflow-x-auto">
              <h2 className="font-semibold mb-2">Applications</h2>
              <table className="min-w-full text-xs border">
                <thead className="bg-gray-100">
                  <tr>
                    <th className="px-2 py-1 text-left">Job</th>
                    <th className="px-2 py-1 text-left">Company</th>
                    <th className="px-2 py-1 text-left">Status</th>
                    <th className="px-2 py-1 text-left">Applied</th>
                  </tr>
                </thead>
                <tbody>
                  {candidate.applications.map((a, idx) => (
                    <tr key={idx} className="odd:bg-white even:bg-gray-50">
                      <td className="px-2 py-1">
                        {a.jobId ? (
                          <Link
                            to={`/jobs/${a.jobId}`}
                            className="underline text-blue-600 dark:text-blue-400"
                          >
                            {a.jobTitle || 'Job'}
                          </Link>
                        ) : (
                          a.jobTitle || '-'
                        )}
                      </td>
                      <td className="px-2 py-1">{a.jobCompany || '-'}</td>
                      <td className="px-2 py-1 capitalize">{a.status || '-'}</td>
                      <td className="px-2 py-1">
                        {a.appliedAt ? new Date(a.appliedAt).toLocaleDateString() : '-'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}