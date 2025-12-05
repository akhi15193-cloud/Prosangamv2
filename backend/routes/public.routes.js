
import express from 'express';
import mongoose from 'mongoose';
import Job from '../models/Job.js';
// NOTE: We previously imported fs, path, uuid and resolved a jobs.json file
// for fallback storage of jobs when the database was unavailable.  This
// application has been refactored to persist all job postings in MongoDB
// exclusively.  The JSON fallback has been removed entirely, so there is
// no need to import filesystem modules or resolve paths.

export default function initPublicRoutes(db) {
  const router = express.Router();

  const candidatesCol = () => db.collection('candidates');
  const usersCol = () => db.collection('users');
  const projectsCol = () => db.collection('projects');

  // Helper to build case-insensitive regex safely
  const rx = (q) => new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');

  /* GET /api/candidates - public search */
  router.get('/candidates', async (req, res) => {
  try {
    const {
      q = '',
      skill = '',
      tag = '',
      location = '',
      resume = '',
      expMin,
      expMax,
    } = req.query;

    const makeRx = (text) =>
      new RegExp(String(text).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');

    const conditions = [];
    if (q) {
      conditions.push({
        $or: [{ name: makeRx(q) }, { email: makeRx(q) }, { summary: makeRx(q) }],
      });
    }
    if (skill) conditions.push({ skills: makeRx(skill) });
    if (location) conditions.push({ location: makeRx(location) });

    const baseFilter = conditions.length ? { $and: conditions } : {};
    const hasFilters = Boolean(q || skill || tag || location || resume);

    // 1) Pull from dedicated candidates collection
    let candsA = hasFilters
      ? await candidatesCol().find(baseFilter).toArray()
      : await candidatesCol().find(baseFilter).limit(500).toArray();

    // 2) Pull from users collection (role=candidate) ALWAYS, then map to candidate-like objects
    const userFilter =
      conditions.length
        ? { $and: conditions, role: 'candidate' }
        : { role: 'candidate' };

    const users = hasFilters
      ? await usersCol().find(userFilter).toArray()
      : await usersCol().find(userFilter).limit(500).toArray();

    const candsB = (users || []).map((u) => ({
      _id: u._id,
      name: u.name || u.fullName || '',
      email: u.email,
      location: u.location || '',
      skills: u.skills || [],
      summary: u.summary || '',
      projects: u.projects || [],
      headline: u.headline || '',
      yearsExperience: u.yearsExperience || u.experience || '',
    }));

    // 3) Merge + dedupe by email
    const byEmail = new Map();
    for (const c of [...(candsA || []), ...(candsB || [])]) {
      const key = (c.email || c._id || '').toString();
      if (!key) continue;
      if (!byEmail.has(key)) byEmail.set(key, c);
      else {
        // merge preferring richer record
        byEmail.set(key, { ...byEmail.get(key), ...c });
      }
    }
    let candidates = Array.from(byEmail.values());

    // 4) In-memory filtering for tag/resume/q broadening
    candidates = candidates.filter((cand) => {
      if (q) {
        const rq = makeRx(q);
        const matchesBase =
          rq.test(String(cand.name || '')) ||
          rq.test(String(cand.email || '')) ||
          rq.test(String(cand.summary || ''));
        const matchesSkill = (cand.skills || []).some((s) => rq.test(String(s)));
        const matchesProject = (cand.projects || []).some((p) => {
          return (
            rq.test(String(p.title || '')) ||
            rq.test(String(p.description || p.desc || '')) ||
            (p.tags || p.tech || []).some((t) => rq.test(String(t)))
          );
        });
        if (!matchesBase && !matchesSkill && !matchesProject) return false;
      }

      if (tag) {
        const rt = makeRx(tag);
        const tagInSkills = (cand.skills || []).some((s) => rt.test(String(s)));
        const tagInProjects = (cand.projects || []).some((p) =>
          (p.tags || p.tech || []).some((t) => rt.test(String(t))),
        );
        if (!tagInSkills && !tagInProjects) return false;
      }

      if (resume) {
        const rr = makeRx(resume);
        const inSummary = rr.test(String(cand.summary || ''));
        const inProjects = (cand.projects || []).some((p) =>
          rr.test(String(p.title || '')) ||
          rr.test(String(p.description || p.desc || '')),
        );
        if (!inSummary && !inProjects) return false;
      }

      return true;
    });

    return res.json(candidates);
  } catch (error) {
    console.error('Failed to fetch candidates', error);
    return res.status(500).json({ error: 'Failed to fetch candidates' });
  }
});
router.get('/jobs-mongo', async (req, res) => {
    try {
      const { q = '', featured = '', limit = '10' } = req.query;
      const and = [];
      if (q) and.push({ $or: [
        { title: rx(q) },
        { description: rx(q) },
        { company: rx(q) },
        { location: rx(q) }
      ] });
      if (String(featured).toLowerCase() === 'true') {
        and.push({ featured: true });
      }
      const filter = and.length ? { $and: and } : {};
      const lim = Math.max(1, Math.min(parseInt(limit) || 10, 50));
      const jobs = await db.collection('jobs').find(filter).sort({ createdAt: -1 }).limit(lim).toArray();
      res.json(jobs); // return array for compatibility
    } catch (e) {
      console.error('Public jobs fetch failed', e);
      res.status(200).json([]);
    }
  });

  /**
   * GET /jobs
   *
   * Public jobs listing. When no ownerEmail query parameter is provided,
   * only jobs that have been approved by an administrator (approved === true
   * or approved field undefined) will be returned. When ownerEmail is
   * provided, all jobs created by that recruiter are returned regardless
   * of approval status. Results are sorted by most recent first. On
   * failure, an empty array is returned.
   */
  router.get('/jobs', async (req, res) => {
    try {
      const ownerEmailRaw = req.query.ownerEmail || '';
      const ownerEmail = String(ownerEmailRaw).trim();
      let jobs = [];
      // Prefer MongoDB if connected
      if (mongoose.connection && mongoose.connection.readyState === 1) {
        const filter = {};
        if (ownerEmail) {
          // Recruiter view: show all jobs belonging to this recruiter regardless of approval
          filter.ownerEmail = new RegExp(`^${ownerEmail}$`, 'i');
        } else {
          // Public view: only show jobs explicitly approved by an administrator
          filter.approved = true;
        }
        const docs = await Job.find(filter).lean();
        jobs = docs.map((doc) => {
          const obj = { ...doc };
          if (!obj.id) obj.id = String(doc._id);
          return obj;
        });
      } else {
        // If the database is not connected, there is no fallback to file-based storage.
        // Return an empty array rather than exposing unapproved or stale jobs.
        jobs = [];
      }
      // Sort descending by created date
      jobs.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
      return res.json(jobs);
    } catch (err) {
      console.error('Public jobs listing failed', err);
      return res.status(200).json([]);
    }
  });

  /**
   * POST /jobs
   *
   * Create a new job posting. Jobs created through this endpoint are
   * automatically marked as unapproved (approved = false) so that an
   * administrator can review and approve them before they become
   * publicly visible. If MongoDB is connected, jobs are stored there and
   * added to the in-memory cache. Otherwise, they are appended to the
   * JSON file used for persistent storage. The request body should
   * include a title, company and ownerEmail at minimum.
   */
  router.post('/jobs', async (req, res) => {
    try {
      const payload = { ...(req.body || {}) };
      // Default values
      payload.approved = false;
      payload.createdAt = new Date();
      payload.ownerEmail = String(payload.ownerEmail || '').trim();
      // Persist via MongoDB when available
      if (mongoose.connection && mongoose.connection.readyState === 1) {
        const doc = await Job.create(payload);
        const obj = doc.toObject();
        if (!obj.id) obj.id = String(doc._id);
        // update cache
        try {
          if (global.mongoJobsCache && Array.isArray(global.mongoJobsCache)) {
            global.mongoJobsCache.unshift(obj);
          }
        } catch {}
        return res.status(201).json(obj);
      }
      // If the database is not connected, we cannot persist the job.  Previously,
      // jobs were appended to a JSON file as a fallback.  That file-based
      // storage has been removed.  Inform the client that persistence
      // failed rather than silently discarding the posting.
      return res.status(503).json({ error: 'Database unavailable, job not saved' });
    } catch (err) {
      console.error('Failed to create job', err);
      return res.status(500).json({ error: 'Failed to create job' });
    }
  });

  /* GET /api/projects - public search */
  router.get('/projects', async (req, res) => {
    try {
      const { q = '', tag = '', owner = '' } = req.query;
      const and = [];
      if (q) and.push({ $or: [
        { title: rx(q) },
        { description: rx(q) },
        { tags: rx(q) }
      ]});
      if (tag) and.push({ tags: rx(tag) });
      if (owner) and.push({ ownerName: rx(owner) });
      const filter = and.length ? { $and: and } : {};
      const results = await projectsCol().find(filter).limit(50).toArray();
      res.json({ ok: true, results });
    } catch (e) {
      console.error('Public projects search failed', e);
      res.status(500).json({ ok: false, error: 'SEARCH_FAILED' });
    }
  });


  /* GET /api/skills - list distinct skills (fail-soft) */
  router.get('/skills', async (req, res) => {
    try {
      const candidates = await candidatesCol().find({}, { projection: { skills: 1 } }).toArray();
      const set = new Set();
      for (const c of candidates) {
        (c.skills || []).forEach(s => { if (typeof s === 'string') set.add(s.trim()); });
      }
      res.json(Array.from(set).sort());
    } catch (e) {
      console.error('Public skills fetch failed', e);
      res.status(200).json([]);
    }
  });

  /* GET /api/locations - list distinct locations (fail-soft) */
  router.get('/locations', async (req, res) => {
    try {
      const candidates = await candidatesCol().find({}, { projection: { location: 1 } }).toArray();
      const set = new Set();
      for (const c of candidates) {
        if (c.location && typeof c.location === 'string') set.add(c.location.trim());
      }
      res.json(Array.from(set).sort());
    } catch (e) {
      console.error('Public locations fetch failed', e);
      res.status(200).json([]);
    }
  });

  return router;
}
