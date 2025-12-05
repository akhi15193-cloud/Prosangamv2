import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../store/auth';
import { upsertCandidate, fetchCandidates } from '../services/candidates';
import { createProject, uploadProjectProof } from '../services/projects';

/**
 * UploadProject
 *
 * A form for candidates to create a new project with rich metadata and optional proof uploads.
 * When the candidate submits the form the app:
 *  1. Ensures their candidate record exists (upsertCandidate)
 *  2. Looks up the candidate ID via fetchCandidates
 *  3. Creates a new project in the project DB with createProject
 *  4. Uploads each attached proof file to /api/projects/:id/proofs
 */
export default function UploadProject() {
  const { user, role } = useAuth();
  const navigate = useNavigate();

  // Only candidates can upload projects. Redirect others.
  if (role !== 'candidate') {
    return (
      <div className="container py-10">
        <h1 className="text-xl font-bold">403 — Not allowed</h1>
        <p className="mt-2">Only candidates can upload projects. Please log in as a candidate.</p>
      </div>
    );
  }

  // Candidate profile fields
  const [cand, setCand] = useState({
    name: user?.name || '',
    email: user?.email || '',
    headline: '',
    location: '',
    skills: ''
  });

  // Project fields. Use array for tech/keywords to support multi-select dropdowns.
  const [proj, setProj] = useState({
    title: '',
    description: '',
    category: '',
    tech: [],
    liveUrl: '',
    sourceUrl: '',
    role: '',
    duration: '',
    teamSize: '',
    responsibilities: '',
    outcomes: ''
  });

  // Attachments (proofs)
  const [files, setFiles] = useState([]);

  // Status message
  const [status, setStatus] = useState('');

  // Pre-fill candidate details on mount if available from auth
  useEffect(() => {
    setCand((prev) => ({
      ...prev,
      name: user?.name || prev.name,
      email: user?.email || prev.email
    }));
  }, [user]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setStatus('Saving project…');
    try {
      // Validate that exactly one of liveUrl, sourceUrl or proof file is provided
      const hasLive = (proj.liveUrl || '').trim() !== '';
      const hasSource = (proj.sourceUrl || '').trim() !== '';
      const hasProof = files.length > 0;
      const providedCount = [hasLive, hasSource, hasProof].filter(Boolean).length;
      if (providedCount !== 1) {
        setStatus('Please provide exactly one: live demo URL, source code URL, or proof upload.');
        return;
      }
      // Ensure candidate record exists or update base fields
      await upsertCandidate({
        name: cand.name,
        email: cand.email,
        headline: cand.headline,
        location: cand.location,
        skills: cand.skills
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
      });
      // Fetch candidate to get ID
      const list = await fetchCandidates({ q: cand.email });
      const me = list.find(
        (c) => (c.email || '').toLowerCase() === cand.email.toLowerCase()
      );
      if (!me) {
        throw new Error('Failed to find candidate record');
      }
      const candidateId = me.id;
      // Build project payload
      const payload = {
        candidateId,
        title: proj.title,
        description: proj.description,
        category: proj.category,
        // tech is already an array of keywords/technologies
        tech: Array.isArray(proj.tech) ? proj.tech : [],
        liveUrl: proj.liveUrl,
        sourceUrl: proj.sourceUrl,
        role: proj.role,
        duration: proj.duration,
        teamSize:
          proj.teamSize && !isNaN(parseInt(proj.teamSize))
            ? parseInt(proj.teamSize)
            : null,
        responsibilities: proj.responsibilities
          .split('\n')
          .map((s) => s.trim())
          .filter(Boolean),
        outcomes: proj.outcomes
          .split('\n')
          .map((s) => s.trim())
          .filter(Boolean)
      };
      // Create project
      const created = await createProject(payload);
      const projectId = created.id;
      // Upload proof files sequentially
      for (const file of files) {
        try {
          await uploadProjectProof(projectId, file);
        } catch (err) {
          console.error('Failed to upload proof', err);
        }
      }
      setStatus('Project uploaded successfully!');
      // Reset form
      setProj({
        title: '',
        description: '',
        category: '',
        tech: [],
        liveUrl: '',
        sourceUrl: '',
        role: '',
        duration: '',
        teamSize: '',
        responsibilities: '',
        outcomes: ''
      });
      setFiles([]);
      // Redirect to dashboard or project list after a short delay
      setTimeout(() => {
        navigate('/dashboard');
      }, 1500);
    } catch (err) {
      console.error(err);
      setStatus(
        'Failed to upload project. Please check the form and try again.'
      );
    }
  };

  return (
    // Wrapped in a plain div instead of framer‑motion component.  Animations were
    // removed to avoid requiring the framer‑motion dependency.
    <div className="container py-10 max-w-4xl">
      <h1 className="text-2xl md:text-3xl font-bold mb-4">Add New Project</h1>
      <form
        className="card grid gap-6"
        onSubmit={handleSubmit}
        encType="multipart/form-data"
      >
        <div>
          <h2 className="font-semibold mb-2">Candidate Details</h2>
          {/* Name */}
          <input
            value={cand.name}
            onChange={(e) =>
              setCand((f) => ({ ...f, name: e.target.value }))
            }
            placeholder="Name"
            required
            className="rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-4 py-2 w-full mb-3"
          />
          {/* Email */}
          <input
            type="email"
            value={cand.email}
            onChange={(e) =>
              setCand((f) => ({ ...f, email: e.target.value }))
            }
            placeholder="Email"
            required
            className="rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-4 py-2 w-full mb-3"
          />
          {/* Headline */}
          <input
            value={cand.headline}
            onChange={(e) =>
              setCand((f) => ({ ...f, headline: e.target.value }))
            }
            placeholder="Headline (e.g., Frontend Developer)"
            className="rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-4 py-2 w-full mb-3"
          />
          {/* Location */}
          <input
            value={cand.location}
            onChange={(e) =>
              setCand((f) => ({ ...f, location: e.target.value }))
            }
            placeholder="Location"
            className="rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-4 py-2 w-full mb-3"
          />
          {/* Skills */}
          <input
            value={cand.skills}
            onChange={(e) =>
              setCand((f) => ({ ...f, skills: e.target.value }))
            }
            placeholder="Skills (comma separated)"
            className="rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-4 py-2 w-full mb-3"
          />
        </div>
        <div>
          <h2 className="font-semibold mb-2">Project Details</h2>
          {/* Title */}
          <input
            value={proj.title}
            onChange={(e) =>
              setProj((f) => ({ ...f, title: e.target.value }))
            }
            placeholder="Project Title"
            required
            className="rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-4 py-2 w-full mb-3"
          />
          {/* Description */}
          <textarea
            value={proj.description}
            onChange={(e) =>
              setProj((f) => ({ ...f, description: e.target.value }))
            }
            rows={4}
            placeholder="Short description of the project"
            className="rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-4 py-2 w-full mb-3"
          />
          {/* Category */}
          <select
            value={proj.category}
            onChange={(e) =>
              setProj((f) => ({ ...f, category: e.target.value }))
            }
            className="rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-4 py-2 w-full mb-3"
          >
            <option value="">Select category</option>
            <option value="tech">Tech</option>
            <option value="non-tech">Non-Tech</option>
          </select>
          {/* Tech stack or keywords dropdown. When category is Tech show programming languages/frameworks, otherwise show general skills/keywords. */}
          {proj.category === 'tech' ? (
            <select
              multiple
              value={proj.tech}
              onChange={(e) => {
                const selected = Array.from(e.target.selectedOptions).map((opt) => opt.value);
                setProj((f) => ({ ...f, tech: selected }));
              }}
              className="rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-4 py-2 w-full mb-3"
            >
              <option value="JavaScript">JavaScript</option>
              <option value="TypeScript">TypeScript</option>
              <option value="Python">Python</option>
              <option value="Java">Java</option>
              <option value="C#">C#</option>
              <option value="Ruby">Ruby</option>
              <option value="Go">Go</option>
              <option value="PHP">PHP</option>
              <option value="HTML">HTML</option>
              <option value="CSS">CSS</option>
              <option value="SQL">SQL</option>
              <option value="React">React</option>
              <option value="Node.js">Node.js</option>
              <option value="Express">Express</option>
              <option value="Next.js">Next.js</option>
              <option value="Angular">Angular</option>
              <option value="Vue">Vue</option>
              <option value="MongoDB">MongoDB</option>
              <option value="PostgreSQL">PostgreSQL</option>
              <option value="MySQL">MySQL</option>
              <option value="AWS">AWS</option>
              <option value="Azure">Azure</option>
              <option value="GCP">GCP</option>
              <option value="Docker">Docker</option>
              <option value="Kubernetes">Kubernetes</option>
              <option value="GraphQL">GraphQL</option>
              <option value="Django">Django</option>
              <option value="Flask">Flask</option>
              <option value="Spring Boot">Spring Boot</option>
              <option value=".NET">.NET</option>
              <option value="Swift">Swift</option>
              <option value="Kotlin">Kotlin</option>
              <option value="Android">Android</option>
              <option value="iOS">iOS</option>
              <option value="Machine Learning">Machine Learning</option>
              <option value="Artificial Intelligence">Artificial Intelligence</option>
              <option value="Data Science">Data Science</option>
              <option value="NLP">NLP</option>
              <option value="Cloud">Cloud</option>
              <option value="CI/CD">CI/CD</option>
            </select>
          ) : (
            <select
              multiple
              value={proj.tech}
              onChange={(e) => {
                const selected = Array.from(e.target.selectedOptions).map((opt) => opt.value);
                setProj((f) => ({ ...f, tech: selected }));
              }}
              className="rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-4 py-2 w-full mb-3"
            >
              <option value="Marketing">Marketing</option>
              <option value="Sales">Sales</option>
              <option value="Finance">Finance</option>
              <option value="Accounting">Accounting</option>
              <option value="HR">HR</option>
              <option value="Human Resources">Human Resources</option>
              <option value="Operations">Operations</option>
              <option value="Manufacturing">Manufacturing</option>
              <option value="Logistics">Logistics</option>
              <option value="Management">Management</option>
              <option value="Project Management">Project Management</option>
              <option value="Business Analysis">Business Analysis</option>
              <option value="Product Management">Product Management</option>
              <option value="Quality Assurance">Quality Assurance</option>
              <option value="Design">Design</option>
              <option value="Content Writing">Content Writing</option>
              <option value="Research">Research</option>
              <option value="Customer Support">Customer Support</option>
              <option value="Customer Success">Customer Success</option>
              <option value="Public Relations">Public Relations</option>
              <option value="Social Media">Social Media</option>
              <option value="Teaching">Teaching</option>
              <option value="Training">Training</option>
              <option value="Consulting">Consulting</option>
              <option value="Recruitment">Recruitment</option>
              <option value="Legal">Legal</option>
              <option value="Procurement">Procurement</option>
              <option value="Administration">Administration</option>
              <option value="Data Entry">Data Entry</option>
            </select>
          )}
          {/* Role */}
          <input
            value={proj.role}
            onChange={(e) =>
              setProj((f) => ({ ...f, role: e.target.value }))
            }
            placeholder="Your role (e.g., Lead developer)"
            className="rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-4 py-2 w-full mb-3"
          />
          {/* Duration */}
          <input
            value={proj.duration}
            onChange={(e) =>
              setProj((f) => ({ ...f, duration: e.target.value }))
            }
            placeholder="Duration (e.g., 6 months)"
            className="rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-4 py-2 w-full mb-3"
          />
          {/* Team size */}
          <input
            type="number"
            min="1"
            value={proj.teamSize}
            onChange={(e) =>
              setProj((f) => ({ ...f, teamSize: e.target.value }))
            }
            placeholder="Team size"
            className="rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-4 py-2 w-full mb-3"
          />
          {/* Responsibilities */}
          <textarea
            value={proj.responsibilities}
            onChange={(e) =>
              setProj((f) => ({ ...f, responsibilities: e.target.value }))
            }
            rows={4}
            placeholder="Responsibilities (one per line)"
            className="rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-4 py-2 w-full mb-3"
          />
          {/* Outcomes */}
          <textarea
            value={proj.outcomes}
            onChange={(e) =>
              setProj((f) => ({ ...f, outcomes: e.target.value }))
            }
            rows={4}
            placeholder="Outcomes (one per line)"
            className="rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-4 py-2 w-full mb-3"
          />
          {/* Live URL */}
          <input
            value={proj.liveUrl}
            onChange={(e) =>
              setProj((f) => ({ ...f, liveUrl: e.target.value }))
            }
            placeholder="Live demo URL"
            className="rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-4 py-2 w-full mb-3"
          />
          {/* Source URL */}
          <input
            value={proj.sourceUrl}
            onChange={(e) =>
              setProj((f) => ({ ...f, sourceUrl: e.target.value }))
            }
            placeholder="Source code URL"
            className="rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-4 py-2 w-full mb-3"
          />
          {/* File attachments */}
          <div className="mb-3">
            <label className="text-sm opacity-80">Upload Proofs (images or documents)</label>
            <input
              type="file"
              multiple
              onChange={(e) => {
                const selected = e.target.files ? Array.from(e.target.files) : [];
                setFiles(selected);
              }}
              className="block mt-1"
            />
          </div>
        </div>
        <button type="submit" className="btn btn-primary">Submit Project</button>
      </form>
      {status && <p className="mt-4 text-sm opacity-80">{status}</p>}
      <div className="mt-4">
        <Link to="/dashboard" className="underline">Back to Dashboard</Link>
      </div>
    </div>
  );
}