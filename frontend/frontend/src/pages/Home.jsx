import { Link, useNavigate } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { fetchProjects } from '../services/projects';
import { fetchJobs } from '../services/jobs';
import { fetchPublicAds } from '../services/ads';
import NetworkCanvas from '../components/NetworkCanvas';
// Import a static graphic to accompany the hero section. The graphic
// provides a visual anchor on wide screens and helps the layout make
// better use of available horizontal space. You can swap this for
// another image in the future without altering the layout.

import api from '../services/api';

export default function Home() {
  const [hotJobs, setHotJobs] = useState([]);
  const [projects, setProjects] = useState([]);
  const [jobs, setJobs] = useState([]);
  const [ads, setAds] = useState([]);
  // Local state for the job search input used in the hero card
  const [query, setQuery] = useState('');
  // Local state for the project search input used in the hero card
  const [projectQuery, setProjectQuery] = useState('');
  const navigate = useNavigate();

  useEffect(() => {
    (async () => { try { const resHot = await api.get('/hot-jobs'); const list = Array.isArray(resHot?.data)?resHot.data:[]; setHotJobs(list); } catch(e){ console.warn('hot-jobs failed', e);} })();
    (async () => {
      try {
        const projs = await fetchProjects({ limit: 3 });
        setProjects(Array.isArray(projs) ? projs : []);
      } catch (e) {
        console.error('Failed to load projects', e);
      }
      try {
        // Request only featured jobs for the Hot Jobs section. If none are
        // returned, the homepage will still display an empty message and
        // instruct recruiters to purchase featured listings. The backend
        // returns all jobs when `featured` is omitted, so limiting the
        // response to featured jobs here simplifies the client logic.
        const res = await fetchJobs({ featured: true });
        // The API helper returns `data` when using axios; fallback to
        // `res.data?.items` if a different HTTP client is used.
        const list = Array.isArray(res.data) ? res.data : res.data?.items || res;
        // Display at most 3 featured jobs on the homepage.
        if (Array.isArray(list) && list.length > 0) {
          setJobs(list.slice(0, 3));
        } else {
          const fallback = await fetchJobs();
          const fallbackList = Array.isArray(fallback.data) ? fallback.data : fallback.data?.items || fallback;
          setJobs(Array.isArray(fallbackList) ? fallbackList.slice(0, 3) : []);
        }
      } catch (e) {
        console.error('Failed to load jobs', e);
      }
      try {
        const adList = await fetchPublicAds();
        setAds(Array.isArray(adList) ? adList.slice(0, 3) : []);
      } catch (e) {
        console.error('Failed to load ads', e);
      }
    })();
  }, []);

  
  // Render job cards in a more attractive way
  const renderJobCard = (job) => (
    <div
      key={job.id || job._id}
      className="bg-white shadow-md rounded-xl p-5 mb-5 hover:shadow-xl transition duration-300"
    >
      <h3 className="text-xl font-bold text-gray-800">{job.title}</h3>
      <p className="text-sm text-gray-500">
        {(job.company || job.companyName || '').trim() || 'Company'} –
        {job.location || 'Remote'}
      </p>
      <div className="flex flex-wrap gap-2 mt-2">
        {(job.skills || []).map((skill) => (
          <span
            key={skill}
            className="text-xs bg-blue-100 text-blue-800 px-2 py-1 rounded"
          >
            {skill}
          </span>
        ))}
      </div>
      {(job.salaryMin || job.salaryMax) && (
        <p className="mt-2 text-green-600 font-medium">
          Salary: ₹{job.salaryMin || 0}
          {job.salaryMax ? `–${job.salaryMax}` : ''}
        </p>
      )}
      <Link
        to={`/jobs/${job.id || job._id}`}
        className="inline-block mt-3 text-sm text-white bg-blue-600 px-4 py-2 rounded hover:bg-blue-700"
      >
        Apply Now
      </Link>
    </div>
  );
  // If no query is entered, navigate to the general jobs page.
  // is entered, navigate to the general jobs page. Otherwise, include the query as a
  // query string parameter. The Jobs page is expected to read this parameter or ignore it.
  const handleHeroSearch = () => {
    const q = query.trim();
    if (q) {
      navigate(`/jobs?q=${encodeURIComponent(q)}`);
    } else {
      navigate('/jobs');
    }
  };

  // Trigger a project search when the user clicks the project search button. If no
  // query is entered, navigate to the general projects page. Otherwise include it
  // as a query string parameter. The Projects page should interpret this.
  const handleProjectSearch = () => {
    const q = projectQuery.trim();
    if (q) {
      navigate(`/projects?q=${encodeURIComponent(q)}`);
    } else {
      navigate('/projects');
    }
  };

  return (
    <>
      {/* Hero Section with dark green theme and network animation */}
      <section className="relative bg-gradient-to-br from-teal-950 via-teal-900 to-teal-950 text-white py-20 md:py-28 overflow-hidden">
        {/* Animated network canvas sits behind all content */}
        <NetworkCanvas />
        {/*
          The inner wrapper uses a responsive max width to fill the available
          horizontal space without being constrained to the default Tailwind
          container. We utilise a CSS grid on medium and larger screens to
          separate the hero into two columns: text on the left and an
          illustration on the right. Animations are applied via
          custom utility classes defined in index.css.
        */}
        <div className="relative z-10 px-6 sm:px-8 md:px-10 max-w-screen-xl mx-auto">
          <div className="grid md:grid-cols-2 gap-12 items-center">
            {/* Left column: headline, tagline and calls to action */}
            <div className="space-y-6 text-center md:text-left animate-slideLeft">
              {/* Feature chip remains at the top */}
              <span className="inline-block bg-teal-700/30 px-4 py-1 rounded-full text-sm font-medium">
                ✨ Smart matching & project‑first profiles
              </span>
              {/* Main heading */}
              <h1 className="text-4xl lg:text-6xl font-extrabold tracking-tight leading-tight">
                Welcome to <span className="text-teal-400">ProSangam</span>
              </h1>
              {/* Tagline emphasising ProSangam’s philosophy */}
              <h2 className="text-2xl md:text-3xl font-semibold italic max-w-prose mx-auto md:mx-0">
                Your work speaks louder than words.
              </h2>
              {/* Detailed description */}
              <p className="text-base md:text-lg lg:text-xl max-w-prose mx-auto md:mx-0 opacity-90">
                ProSangam is a modern Indian job and project portal built to bridge the gap between talented professionals and forward‑thinking employers.
                Whether through your resume or your real projects, ProSangam helps you showcase your skills, connect with the right opportunities, and grow your career.
              </p>
              {/* Category chips */}
              <div className="flex flex-wrap md:flex-nowrap justify-center md:justify-start gap-3 mt-4">
                {['Tech', 'Non‑Tech', 'Remote', 'Fresher'].map((cat) => (
                  <span
                    key={cat}
                    className="px-4 py-1 rounded-full bg-white/10 text-xs md:text-sm uppercase whitespace-nowrap border border-teal-500/30"
                  >
                    {cat}
                  </span>
                ))}
              </div>
              {/* CTA buttons */}
              <div className="flex flex-col sm:flex-row sm:inline-flex justify-center md:justify-start gap-4 mt-8">
                <Link to="/register" className="btn btn-primary animate-fade">
                  I’m a Candidate
                </Link>
                <Link
                  to="/register"
                  className="btn btn-secondary animate-fade"
                  style={{ animationDelay: '100ms' }}
                >
                  I’m a Recruiter
                </Link>
                <button
                  onClick={handleHeroSearch}
                  className="btn btn-outline animate-fade"
                  style={{ animationDelay: '200ms' }}
                >
                  Browse Jobs
                </button>
              </div>
              {/* Insights row */}
              <div
                className="flex flex-wrap justify-center md:justify-start gap-4 text-sm md:text-base opacity-80 mt-6 animate-fade"
                style={{ animationDelay: '300ms' }}
              >
                <div className="flex items-center gap-2 bg-white/10 px-3 py-2 rounded-full">
                  <span className="font-semibold">Trending</span>
                  <span className="text-teal-400">Marketing Manager</span>
                </div>
                <div className="flex items-center gap-2 bg-white/10 px-3 py-2 rounded-full">
                  <span className="font-semibold">Avg. time‑to‑apply</span>
                  <span className="text-teal-400">~60s</span>
                </div>
              </div>
              {/* Domain chips row */}
              <div
                className="mt-8 overflow-x-auto pb-2 animate-fade"
                style={{ animationDelay: '400ms' }}
              >
                <div className="flex gap-3 whitespace-nowrap">
                  {[
                    'DevOps',
                    'Data Science',
                    'Design',
                    'Finance',
                    'Marketing',
                    'Cloud',
                    'Security',
                    'SRE',
                    'Python',
                    'Analytics',
                    'Copywriting',
                    'HR',
                    'Sales',
                  ].map((domain) => (
                    <span
                      key={domain}
                      className="px-4 py-2 bg-white/10 rounded-full text-sm hover:bg-white/20 cursor-default"
                    >
                      {domain}
                    </span>
                  ))}
                </div>
              </div>
            </div>
            {/* Right column: search cards and trending jobs */}
            <div className="flex justify-center mt-10 md:mt-0 animate-slideRight">
              <div className="w-full max-w-md bg-teal-900/50 rounded-2xl p-6 backdrop-blur-md ring-1 ring-white/10 shadow-lg space-y-5">
                {/* Job search bar */}
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Search jobs…"
                    className="flex-1 px-4 py-2 rounded-lg bg-teal-950/70 border border-teal-800 text-white placeholder-teal-300 focus:outline-none focus:ring-2 focus:ring-teal-500"
                  />
                  <button
                    onClick={handleHeroSearch}
                    className="btn btn-secondary flex-none"
                  >
                    Search
                  </button>
                </div>
                {/* Project search bar */}
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={projectQuery}
                    onChange={(e) => setProjectQuery(e.target.value)}
                    placeholder="Search projects…"
                    className="flex-1 px-4 py-2 rounded-lg bg-teal-950/70 border border-teal-800 text-white placeholder-teal-300 focus:outline-none focus:ring-2 focus:ring-teal-500"
                  />
                  <button
                    onClick={handleProjectSearch}
                    className="btn btn-secondary flex-none"
                  >
                    Search
                  </button>
                </div>
                <div>
                  <h3 className="text-lg font-semibold mb-2">Trending Jobs</h3>
                  {jobs.length > 0 ? (
                    <ul className="space-y-1 text-sm">
                      {jobs.map((j) => (
                        <li key={j.id} className="truncate">
                          {/* Wrap job title in a link to allow navigation to job details */}
                          <Link to={`/jobs/${j.id}`} className="hover:underline">
                            {j.title || 'Job'}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-sm opacity-70">No jobs available.</p>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Trending Projects */}
      <section className="py-16 bg-teal-950 text-white">
        <div className="container space-y-6">
          <h2 className="text-2xl md:text-3xl font-bold">Trending Projects</h2>
          {projects.length === 0 ? (
            <p className="opacity-70">No projects available.</p>
          ) : (
            <div className="grid md:grid-cols-3 gap-6">
              {projects.map((p) => (
                <Link key={p.id} to={`/projects/${p.id}`} className="rounded-lg p-4 bg-teal-900 hover:bg-teal-800 transition">
                  <h3 className="font-semibold mb-1 text-white">{p.title}</h3>
                  <p className="text-sm opacity-70 mb-2">{p.candName || 'Unknown candidate'}</p>
                  <p className="text-sm line-clamp-3 opacity-80">{p.description}</p>
                </Link>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Hot Jobs */}
      <section className="py-16 bg-teal-900 text-white">
        <div className="container space-y-6">
          <h2 className="text-2xl md:text-3xl font-bold">Hot Jobs</h2>
          {hotJobs.length === 0 ? (
            <p className="opacity-70">No jobs available.</p>
          ) : (
            <div className="grid md:grid-cols-3 gap-6">
              {hotJobs.slice(0, 3).map((j) => (
                <Link
                  key={j.id || j._id}
                  to={`/jobs/${j.id || j._id}`}
                  className="rounded-lg p-4 bg-teal-800 hover:bg-teal-700 transition"
                >
                  <h3 className="font-semibold mb-1 text-white">{j.title}</h3>
                  <p className="text-sm opacity-70 mb-1">
                    {(j.company || j.companyName || '').trim() || 'Company'}
                  </p>
                  <p className="text-sm opacity-70">{(j.location || 'Remote') || 'Remote'}</p>
                  <p className="text-sm line-clamp-3 opacity-80 mt-2">{j.description || ''}</p>
                </Link>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Featured Ads/Courses */}
      <section className="py-16 bg-teal-950 text-white">
        <div className="container space-y-6">
          <h2 className="text-2xl md:text-3xl font-bold">Featured Courses &amp; Ads</h2>
          {ads.length === 0 ? (
            <p className="opacity-70">No advertisements to display.</p>
          ) : (
            <div className="grid md:grid-cols-3 gap-6">
              {ads.map((ad) => (
                <a
                  key={ad.id}
                  href={ad.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="rounded-lg p-4 flex flex-col bg-teal-900 hover:bg-teal-800 transition"
                >
                  {ad.imageUrl && (
                    <img
                      src={ad.imageUrl}
                      alt={ad.title}
                      className="h-40 w-full object-cover rounded-md mb-3"
                    />
                  )}
                  <h3 className="font-semibold mb-1 text-white">{ad.title}</h3>
                  <p className="text-sm opacity-80 line-clamp-3">{ad.description}</p>
                </a>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Why ProSangam */}
      <section className="py-16 bg-teal-900 text-white">
        <div className="container space-y-6">
          <h2 className="text-2xl md:text-3xl font-bold">Why ProSangam</h2>
          <div className="grid md:grid-cols-3 gap-6">
            {[
              ['Project‑first profiles', 'Showcase real projects alongside your profile to stand out.'],
              ['Smart matching', 'Advanced search and filters help recruiters find the right fit quickly.'],
              ['Community‑driven', 'Discover jobs, connect with peers and join our growing community.'],
            ].map(([title, desc], idx) => (
              <div
                key={title}
                className="rounded-lg p-6 bg-teal-800 hover:bg-teal-700 transition animate-slideUp"
                style={{ animationDelay: `${idx * 120}ms` }}
              >
                <p className="font-semibold mb-2">{title}</p>
                <p className="opacity-80">{desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
