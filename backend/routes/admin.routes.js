import express from "express";
import mongoose from "mongoose";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import User from "../models/User.js";
import Job from "../models/Job.js";
import Project from "../models/Project.js";
import Application from "../models/Application.js";
import Connection from "../models/Connection.js";
import Message from "../models/Message.js";
import Recruiter from "../models/Recruiter.js";

const router = express.Router();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const RECR_DB_PATH = path.join(__dirname, "..", "data", "recruiters.json");

const readRecrs = () => {
  try {
    const raw = fs.readFileSync(RECR_DB_PATH, "utf-8");
    const data = JSON.parse(raw || "[]");
    return Array.isArray(data) ? data : [];
  } catch (_) {
    return [];
  }
};

const getRecruiterExtraByEmail = (email) => {
  const em = String(email || "").toLowerCase();
  const rs = readRecrs();
  return rs.find(r => String(r.email || "").toLowerCase() === em) || null;
};


// ---- Helper: list candidates from separate 'candidates' collection
async function listCandidatesFromCollection(req) {
  const db = mongoose.connection.db;
  const col = db.collection('candidates');
  const q = (req.query.q || req.query.search || req.query.candidateName || '').toString().trim();
  const page = Math.max(1, parseInt(req.query.page || '1', 10));
  const limit = Math.min(100, Math.max(1, parseInt(req.query.limit || '20', 20)));
  const skip = (page - 1) * limit;

  const filter = {};
  if (q) {
    filter.$or = [
      { name: { $regex: q, $options: 'i' } },
      { email: { $regex: q, $options: 'i' } },
      { location: { $regex: q, $options: 'i' } },
    ];
  }

  const cursor = col.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit);
  const docs = await cursor.toArray();
  let users = docs.map(d => ({
    _id: d._id,
    name: d.name || '',
    email: d.email || '',
    role: 'candidate',
    location: d.location || '-',
    createdAt: d.createdAt || (d._id && d._id.getTimestamp ? d._id.getTimestamp() : null)
  }));
  // Fallback: if no records exist in the standalone candidates collection, fetch
  // candidate users from the User collection. This addresses scenarios where
  // candidate accounts are stored only in the users collection and the
  // candidates collection is empty.
  if (!users || users.length === 0) {
    const filterUser = { role: /candidate/i };
    if (q) {
      filterUser.$or = [
        { name: new RegExp(q, 'i') },
        { email: new RegExp(q, 'i') },
        { company: new RegExp(q, 'i') },
        { location: new RegExp(q, 'i') }
      ];
    }
    const userDocs = await User.find(filterUser).sort({ createdAt: -1 }).skip(skip).limit(limit).lean();
    users = userDocs.map(u => ({
      _id: u._id,
      name: u.name || '',
      email: u.email || '',
      role: u.role || 'candidate',
      location: u.location || '-',
      createdAt: u.createdAt || (u._id && u._id.getTimestamp ? u._id.getTimestamp() : null)
    }));
  }
  return users;
}


function asInt(v, d=0){ const n = parseInt(v, 10); return Number.isFinite(n) ? n : d; }
function asPageQuery(req){
  const page = Math.max(1, asInt(req.query.page, 1));
  const limit = Math.min(100, Math.max(1, asInt(req.query.limit, 20)));
  const skip = (page-1) * limit;
  return { page, limit, skip }
;
}

// ---- Admin dashboard stats
router.get('/admin/stats', async (req, res) => {
  /**
   * Returns a set of aggregate statistics for the admin dashboard. The response
   * includes counts of jobs, projects, applications, messages, recruiters and
   * candidates. It also returns an object keyed by application status (e.g.,
   * "Applied", "Shortlisted", "Rejected", "Selected") containing the
   * corresponding counts. If any count fails, the value will default to 0
   * rather than causing a server error.
   */
  try {
    const [jobs, projects, applications, messages, recruiters, candidates, statusAgg] = await Promise.all([
      Job.countDocuments({}).catch(() => 0),
      Project.countDocuments({}).catch(() => 0),
      Application.countDocuments({}).catch(() => 0),
      Message.countDocuments({}).catch(() => 0),
      User.countDocuments({ role: { $regex: /^recruiter$/i } }).catch(() => 0),
      User.countDocuments({ role: { $regex: /^candidate$/i } }).catch(() => 0),
      // Aggregate applications by status into an array of {_id: status, count: n}
      Application.aggregate([
        { $group: { _id: '$status', count: { $sum: 1 } } },
      ]).catch(() => []),
    ]);
    // Build a normalized status counts object
    const applicationStatusCounts = {};
    for (const row of statusAgg || []) {
      const key = row?._id || '';
      if (!key) continue;
      applicationStatusCounts[key] = row.count || 0;
    }
    // Ensure all known statuses exist with at least 0
    const knownStatuses = ['Applied', 'Shortlisted', 'Rejected', 'Selected'];
    for (const status of knownStatuses) {
      if (applicationStatusCounts[status] == null) applicationStatusCounts[status] = 0;
    }
    return res.json({ jobs, projects, applications, messages, recruiters, candidates, applicationStatusCounts });
  } catch (e) {
    console.error('GET /admin/stats error', e);
    return res.status(200).json({
      jobs: 0,
      projects: 0,
      applications: 0,
      messages: 0,
      recruiters: 0,
      candidates: 0,
      applicationStatusCounts: {
        Applied: 0,
        Shortlisted: 0,
        Rejected: 0,
        Selected: 0,
      },
    });
  }
});

// ---- Users (list) with robust role filter + search + pagination
async function listUsersHandler(req, res) {
  try {
    const role = (req.query.role || '').trim();
    const q    = (req.query.q || req.query.search || req.query.name || '').toString().trim();
    const page = Math.max(1, parseInt(req.query.page || '1', 10));
    const limit= Math.min(100, Math.max(1, parseInt(req.query.limit || '20', 20)));
    const skip = (page - 1) * limit;

    if (role && /^candidate$/i.test(role)) {
      const users = await listCandidatesFromCollection(req);
      return res.json({ users });
    }

    const filter = {};
    if (role) filter.role = new RegExp(`^${role}$`, 'i');
    if (q) {
      filter.$or = [
        { name:  new RegExp(q, 'i') },
        { email: new RegExp(q, 'i') },
        { company: new RegExp(q, 'i') },
        { location: new RegExp(q, 'i') },
      ];
    }

    let users = await User.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean();
    if (users.length === 0 && role) {
      const alt = role.toLowerCase() === 'recruiter' ? ['Recruiter', 'recruiters'] : ['Candidate', 'candidates'];
      users = await User.find({ role: { $in: [role, ...alt] } })
        .sort({ createdAt: -1 }).skip(skip).limit(limit).lean();
    }
    res.json({ users });
  } catch (e) {
    console.error('GET /admin/users error', e);
    res.json({ users: [] });
  }
}

router.get('/admin/users', listUsersHandler);

// ---- Aliases (list)


// ---- Candidate detail by email
router.get('/admin/candidates/:email', async (req, res) => {
  try {
    const raw = req.params.email || '';
    const emailParam = decodeURIComponent(raw).toLowerCase();
    if (!emailParam) {
      return res.status(400).json({ error: 'missing_email' });
    }
    // Attempt to find candidate in the standalone candidates collection
    const db = mongoose.connection.db;
    const col = db.collection('candidates');
    let user = await col.findOne({ email: { $regex: `^${emailParam}$`, $options: 'i' } });
    // Fallback to the User model if not found in candidates
    if (!user) {
      user = await User.findOne({
        email: new RegExp(`^${emailParam}$`, 'i'),
        role: { $regex: /^candidate$/i },
      }).lean();
    }
    if (!user) {
      return res.status(404).json({ error: 'Candidate not found' });
    }
    // Fetch associated applications and projects
    const [applications, projects] = await Promise.all([
      Application.find({ candidateEmail: new RegExp(`^${emailParam}$`, 'i') }).lean().catch(() => []),
      Project.find({ ownerEmail: new RegExp(`^${emailParam}$`, 'i') }).lean().catch(() => []),
    ]);
    const candidate = {
      ...user,
      numApplications: Array.isArray(applications) ? applications.length : 0,
      numProjects: Array.isArray(projects) ? projects.length : 0,
      applications: Array.isArray(applications) ? applications : [],
      projects: Array.isArray(projects) ? projects : [],
    };
    return res.json({ candidate });
  } catch (e) {
    console.error('GET /admin/candidates/:email error', e);
    return res.status(500).json({ error: 'Failed to load candidate' });
  }
});

// ---- Jobs list
// Supports optional `pending=true` query parameter to list only unapproved jobs.
router.get('/admin/jobs', async (req, res) => {
  try {
    const { skip, limit } = asPageQuery(req);
    const pending = String(req.query.pending || '').toLowerCase() === 'true';
    // Exclude placeholder jobs that do not have an ownerEmail (untitled/unknown roles)
    // Always enforce the presence of ownerEmail unless explicitly disabled.
    const filter = { ownerEmail: { $exists: true, $ne: '' } };
    if (pending) {
      // Return jobs that are not yet approved (approved is false or missing)
      filter.$or = [
        { approved: false },
        { approved: { $exists: false } },
      ];
    }
    const jobs = await Job.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean();
    res.json({ jobs });
  } catch (e) {
    console.error('GET /admin/jobs error', e);
    res.json({ jobs: [] });
  }
});

// ---- Approve a job posting
// Admin can call POST /admin/jobs/:id/approve to mark a job as approved.
router.post('/admin/jobs/:id/approve', async (req, res) => {
  try {
    const id = req.params.id;
    if (!id) return res.status(400).json({ error: 'missing_id' });
    // Update the job's approved flag to true
    const job = await Job.findByIdAndUpdate(id, { approved: true }, { new: true }).lean();
    if (!job) return res.status(404).json({ error: 'job_not_found' });
    // Update the in-memory cache if present
    try {
      if (global.mongoJobsCache && Array.isArray(global.mongoJobsCache)) {
        global.mongoJobsCache = global.mongoJobsCache.map(j => {
          const jid = j._id ? String(j._id) : (j.id ? String(j.id) : '');
          if (jid === String(id)) {
            return { ...j, approved: true };
          }
          return j;
        });
      }
    } catch {}
    return res.json({ ok: true, job });
  } catch (e) {
    console.error('POST /admin/jobs/:id/approve error', e);
    return res.status(500).json({ error: 'failed_to_approve' });
  }
});

// ---- Reject (unapprove) a job posting
// Admin can call POST /admin/jobs/:id/reject to mark a job as unapproved.
router.post('/admin/jobs/:id/reject', async (req, res) => {
  try {
    const id = req.params.id;
    if (!id) return res.status(400).json({ error: 'missing_id' });
    const job = await Job.findByIdAndUpdate(id, { approved: false }, { new: true }).lean();
    if (!job) return res.status(404).json({ error: 'job_not_found' });
    try {
      if (global.mongoJobsCache && Array.isArray(global.mongoJobsCache)) {
        global.mongoJobsCache = global.mongoJobsCache.map(j => {
          const jid = j._id ? String(j._id) : (j.id ? String(j.id) : '');
          if (jid === String(id)) {
            return { ...j, approved: false };
          }
          return j;
        });
      }
    } catch {}
    return res.json({ ok: true, job });
  } catch (e) {
    console.error('POST /admin/jobs/:id/reject error', e);
    return res.status(500).json({ error: 'failed_to_reject' });
  }
});

// ---- Create a job on behalf of a recruiter
// Admins can post jobs directly for any recruiter. Jobs created via this
// endpoint are automatically approved (since an admin is creating them) and
// may include a `featured` flag to highlight them on the public listing.
router.post('/admin/jobs', async (req, res) => {
  try {
    const payload = { ...(req.body || {}) };
    // Validate required fields
    const ownerEmail = String(payload.ownerEmail || '').trim();
    const title = String(payload.title || '').trim();
    const company = String(payload.company || '').trim();
    if (!ownerEmail || !title || !company) {
      return res.status(400).json({ error: 'missing_fields', message: 'ownerEmail, title and company are required' });
    }
    // Normalize boolean fields
    payload.featured = Boolean(payload.featured);
    // Admin-created jobs are automatically approved
    payload.approved = true;
    payload.createdAt = payload.createdAt ? new Date(payload.createdAt) : new Date();
    // Persist the job
    const doc = await Job.create(payload);
    const obj = doc.toObject();
    if (!obj.id) obj.id = String(doc._id);
    return res.status(201).json(obj);
  } catch (e) {
    console.error('POST /admin/jobs error', e);
    return res.status(500).json({ error: 'failed_to_create_job' });
  }
});

// ---- Projects list
router.get('/admin/projects', async (req, res) => {
  try {
    const { skip, limit } = asPageQuery(req);
    const projects = await Project.find({}).sort({ createdAt: -1 }).skip(skip).limit(limit).lean();
    res.json({ projects });
  } catch (e) {
    console.error('GET /admin/projects error', e);
    res.json({ projects: [] });
  }
});

// ---- Applications list
router.get('/admin/applications', async (req, res) => {
  try {
    const { skip, limit } = asPageQuery(req);
    const apps = await Application.find({}).sort({ createdAt: -1 }).skip(skip).limit(limit).lean();
    res.json({ applications: apps });
  } catch (e) {
    console.error('GET /admin/applications error', e);
    res.json({ applications: [] });
  }
});

// ---- Global skills and locations computed from candidates
router.get('/skills', async (req, res) => {
  try {
    const db = mongoose.connection.db;
    const col = db.collection('candidates');
    const docs = await col.find({}, { projection: { skills: 1 } }).toArray();
    const set = new Set();
    for (const d of docs) {
      const arr = Array.isArray(d.skills) ? d.skills : [];
      for (const s of arr) if (typeof s === 'string' && s.trim()) set.add(s.trim());
    }
    res.json(Array.from(set).sort());
  } catch (e) {
    console.error('GET /skills (admin) error', e);
    res.status(200).json([]);
  }
});

router.get('/locations', async (req, res) => {
  try {
    const db = mongoose.connection.db;
    const col = db.collection('candidates');
    const docs = await col.find({}, { projection: { location: 1 } }).toArray();
    const set = new Set();
    for (const d of docs) {
      if (typeof d.location === 'string' && d.location.trim()) set.add(d.location.trim());
    }
    res.json(Array.from(set).sort());
  } catch (e) {
    console.error('GET /locations (admin) error', e);
    res.status(200).json([]);
  }
});

// ---- Combined admin data (skills + locations)
router.get('/admin/data', async (req, res) => {
  try {
    const db = mongoose.connection.db;
    const col = db.collection('candidates');
    const docs = await col.find({}, { projection: { skills: 1, location: 1 } }).toArray();
    const skillsSet = new Set();
    const locSet = new Set();
    for (const d of docs) {
      const arr = Array.isArray(d.skills) ? d.skills : [];
      for (const s of arr) if (typeof s === 'string' && s.trim()) skillsSet.add(s.trim());
      if (typeof d.location === 'string' && d.location.trim()) locSet.add(d.location.trim());
    }
    res.json({ skills: Array.from(skillsSet).sort(), locations: Array.from(locSet).sort() });
  } catch (err) {
    console.error('admin/data error', err);
    res.status(200).json({ skills: [], locations: [] });
  }
});


// ---- Plain list endpoints for AdminList.jsx (returns array directly)
router.get('/admin/list/candidates', async (req, res) => {
  try {
    req.query.role = 'candidate';
    const out = [];
    const usersRes = await (async () => {
      try {
        const users = await listCandidatesFromCollection(req);
        // Add project and application counts for each candidate
        const enriched = await Promise.all(
          users.map(async (u) => {
            const email = (u.email || '').toLowerCase();
            let numProjects = 0;
            let numApplications = 0;
            try {
              numProjects = await Project.countDocuments({ ownerEmail: new RegExp(`^${email}$`, 'i') });
            } catch {}
            try {
              numApplications = await Application.countDocuments({ candidateEmail: new RegExp(`^${email}$`, 'i') });
            } catch {}
            return { ...u, numProjects, numApplications };
          })
        );
        return enriched;
      } catch (e) {
        return [];
      }
    })();
    res.json(usersRes); // array
  } catch (e) {
    console.error('GET /admin/list/candidates error', e);
    res.json([]);
  }
});

router.get('/admin/list/recruiters', async (req, res) => {
  try {
    const q    = (req.query.q || req.query.search || req.query.name || '').toString().trim();
    const page = Math.max(1, parseInt(req.query.page || '1', 10));
    const limit= Math.min(100, Math.max(1, parseInt(req.query.limit || '20', 20)));
    const skip = (page - 1) * limit;

    const filter = { role: /recruiter/i };
    if (q) {
      filter.$or = [
        { name:  new RegExp(q, 'i') },
        { email: new RegExp(q, 'i') },
        { company: new RegExp(q, 'i') },
        { location: new RegExp(q, 'i') },
      ];
    }
    const users = await User.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean();
    // Add job and application counts per recruiter
    const enriched = await Promise.all(
      users.map(async (u) => {
        const email = (u.email || '').toLowerCase();
        let numJobs = 0;
        let numApplications = 0;
        try {
          numJobs = await Job.countDocuments({ ownerEmail: new RegExp(`^${email}$`, 'i') });
        } catch {}
        try {
          numApplications = await Application.countDocuments({ recruiterEmail: new RegExp(`^${email}$`, 'i') });
        } catch {}
        return { ...u, numJobs, numApplications };
      })
    );
    res.json(enriched);
  } catch (e) {
    console.error('GET /admin/list/recruiters error', e);
    res.json([]);
  }
});


// ---- Array-returning aliases (UI expects arrays at these paths)
router.get('/admin/recruiters', async (req, res) => {
  try {
    const q    = (req.query.q || req.query.search || req.query.name || '').toString().trim();
    const page = Math.max(1, parseInt(req.query.page || '1', 10));
    const limit= Math.min(100, Math.max(1, parseInt(req.query.limit || '20', 20)));
    const skip = (page - 1) * limit;

    const filter = { role: /recruiter/i };
    if (q) {
      filter.$or = [
        { name:  new RegExp(q, 'i') },
        { email: new RegExp(q, 'i') },
        { company: new RegExp(q, 'i') },
        { location: new RegExp(q, 'i') },
      ];
    }
    const users = await User.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean();
    // Enhance each recruiter with job and application counts
    const enriched = await Promise.all(
      users.map(async (u) => {
        const email = (u.email || '').toLowerCase();
        let numJobs = 0;
        let numApplications = 0;
        try {
          numJobs = await Job.countDocuments({ ownerEmail: new RegExp(`^${email}$`, 'i') });
        } catch {}
        try {
          numApplications = await Application.countDocuments({ recruiterEmail: new RegExp(`^${email}$`, 'i') });
        } catch {}
        return { ...u, numJobs, numApplications };
      })
    );
    res.json(enriched);
  } catch (e) {
    console.error('GET /admin/recruiters (array) error', e);
    res.json([]);
  }
});

router.get('/admin/candidates', async (req, res) => {
  try {
    const users = await listCandidatesFromCollection(req);
    // Augment each candidate with project and application counts
    const enriched = await Promise.all(
      users.map(async (u) => {
        const email = (u.email || '').toLowerCase();
        let numProjects = 0;
        let numApplications = 0;
        try {
          numProjects = await Project.countDocuments({ ownerEmail: new RegExp(`^${email}$`, 'i') });
        } catch {}
        try {
          numApplications = await Application.countDocuments({ candidateEmail: new RegExp(`^${email}$`, 'i') });
        } catch {}
        return { ...u, numProjects, numApplications };
      })
    );
    res.json(enriched); // array
  } catch (e) {
    console.error('GET /admin/candidates (array) error', e);
    res.json([]);
  }
});

// ---- Connections list (admin)
// Returns all connection documents from MongoDB so the admin reports page
// can compute connection status breakdowns (pending, accepted, rejected).
// Each connection is enriched with the from/to user details. When MongoDB
// is not connected, the route returns an empty array instead of throwing.
router.get('/admin/connections', async (req, res) => {
  try {
    // Ensure Mongo connection is ready
    if (!mongoose.connection || mongoose.connection.readyState !== 1) {
      return res.json([]);
    }
    // Optional status filter: ?status=pending
    const { status } = req.query || {};
    const filter = {};
    if (status) {
      filter.status = new RegExp(`^${String(status).trim()}$`, 'i');
    }
    const docs = await Connection.find(filter).sort({ createdAt: -1 }).lean();
    // Map docs to DTOs expected by admin UI
    const results = [];
    for (const doc of docs) {
      let fromUser = null;
      let toUser = null;
      try {
        fromUser = await User.findById(doc.fromId).lean();
      } catch {}
      try {
        toUser = await User.findById(doc.toId).lean();
      } catch {}
      results.push({
        id: String(doc._id),
        fromEmail: fromUser?.email || '',
        fromName: fromUser?.name || '',
        fromRole: fromUser?.role || '',
        toEmail: toUser?.email || '',
        toName: toUser?.name || '',
        toRole: toUser?.role || '',
        status: doc.status || '',
        createdAt: doc.createdAt,
        updatedAt: doc.updatedAt,
      });
    }
    return res.json(results);
  } catch (e) {
    console.error('GET /admin/connections error', e);
    return res.json([]);
  }
});


// ---- Admin detail route aliases (to match various front-end callers)
// Candidate detail handler
//
// Similar to the recruiter detail endpoint above, this returns a detailed
// candidate object along with their projects and applications. The
// candidate record is returned under a `candidate` property so that
// clients can reliably access `res.data.candidate`. It also includes
// `numProjects` and `numApplications` counts computed from the
// associated arrays.
const getCandidateByEmail = async (req, res) => {
  try {
    const raw = req.params.email || '';
    const emailParam = decodeURIComponent(raw).toLowerCase();
    if (!emailParam) {
      return res.status(400).json({ error: 'missing_email' });
    }
    // Attempt to fetch candidate document from the standalone candidates collection
    const db = mongoose.connection.db;
    const col = db.collection('candidates');
    let user = await col.findOne({ email: { $regex: `^${emailParam}$`, $options: 'i' } });
    // Fallback to the User model if not found in candidates
    if (!user) {
      user = await User.findOne({
        email: new RegExp(`^${emailParam}$`, 'i'),
        role: { $regex: /^candidate$/i },
      }).lean();
    }
    if (!user) {
      return res.status(404).json({ error: 'Candidate not found' });
    }
    // Fetch applications and projects associated with this candidate
    const [applications, projects] = await Promise.all([
      Application.find({ candidateEmail: new RegExp(`^${emailParam}$`, 'i') }).lean().catch(() => []),
      Project.find({ ownerEmail: new RegExp(`^${emailParam}$`, 'i') }).lean().catch(() => []),
    ]);
    const candidate = {
      ...user,
      numApplications: Array.isArray(applications) ? applications.length : 0,
      numProjects: Array.isArray(projects) ? projects.length : 0,
      applications: Array.isArray(applications) ? applications : [],
      projects: Array.isArray(projects) ? projects : [],
    };
    return res.json({ candidate });
  } catch (e) {
    console.error('admin candidate detail error', e);
    return res.status(500).json({ error: 'Failed to load candidate' });
  }
};

const getRecruiterByEmail = async (req, res) => {
  try {
    const emailParam = decodeURIComponent(req.params.email);
    const user = await User.findOne({ email: emailParam }).lean();
    if (!user) return res.status(404).json({ error: 'Recruiter not found' });
    const profile = {
      _id: user._id,
      name: user.name || '',
      email: user.email || '',
      role: user.role || 'recruiter',
      company: user.company || '',
      location: user.location || '-',
      createdAt: user.createdAt || (user._id && user._id.getTimestamp ? user._id.getTimestamp() : null)
    };
    return res.json(profile);
  } catch (e) {
    console.error('admin recruiter detail error', e);
    return res.status(500).json({ error: 'Failed to load recruiter' });
  }
};

// Candidate detail aliases
router.get('/admin/candidates/:email', getCandidateByEmail);
router.get('/candidates/email/:email', getCandidateByEmail);
router.get('/admin/user/candidate/:email', getCandidateByEmail);
router.get('/admin/users/candidate/:email', getCandidateByEmail);

// Recruiter detail aliases
//
// The admin dashboard expects recruiter details to include job and application
// statistics as well as the recruiter record itself. The previous
// implementation returned only a minimal profile object, which caused
// downstream admin pages to render "Not found" because the expected
// fields were undefined. To address this, we assemble a richer recruiter
// payload here. The returned object is wrapped in a `recruiter`
// property so that clients can reliably access `res.data.recruiter` for
// the recruiter record, along with `jobs` and `applications` arrays and
// their counts.


const updateRecruiterStatus = async (req, res) => {
  try {
    const raw = req.params.email || "";
    const emailParam = decodeURIComponent(raw).toLowerCase();
    const { isActive } = req.body || {};

    if (typeof isActive !== "boolean") {
      console.warn("updateRecruiterStatus: invalid or missing isActive in body", req.body);

      return res.status(400).json({ error: "isActive_boolean_required" });
    }

    const user = await User.findOneAndUpdate(
      { email: new RegExp(`^${emailParam}$`, "i"), role: { $regex: /^recruiter$/i } },
      { isActive },
      { new: true }
    ).lean();

    if (!user) {
      return res.status(404).json({ error: "Recruiter not found" });
    }

    return res.json({ recruiter: user });
  } catch (e) {
    console.error("updateRecruiterStatus error", e);
    return res.status(500).json({ error: "Failed to update recruiter status" });
  }
};


const getRecruiterDetails = async (req, res) => {
  try {
    const raw = req.params.email || "";
    const emailParam = decodeURIComponent(raw).toLowerCase();

    if (!emailParam) {
      return res.status(400).json({ error: "missing_email" });
    }

    // 1) Try to find recruiter user in MongoDB
    let user = await User.findOne({
      email: new RegExp(`^${emailParam}$`, "i"),
      role: { $regex: /^recruiter$/i },
    }).lean();

    let recruiterProfile = null;

    if (user) {
      // 2a) If user exists, try Recruiter collection profile
      try {
        recruiterProfile = await Recruiter.findOne({ userId: user._id }).lean();
      } catch (err) {
        console.warn("Failed to load Recruiter profile for admin detail:", err);
      }
    } else {
      // 2b) Fallback: build recruiter from recruiters.json if user not found
      const extraFallback = getRecruiterExtraByEmail(emailParam);
      if (!extraFallback) {
        // Really no info at all
        return res.status(404).json({ error: "Recruiter not found" });
      }

      user = {
        _id: extraFallback._id || undefined,
        email: extraFallback.email || emailParam,
        role: "recruiter",
        name:
          extraFallback.name ||
          extraFallback.fullName ||
          extraFallback.companyName ||
          extraFallback.company ||
          emailParam,
        company: extraFallback.company || extraFallback.companyName || "",
        location:
          extraFallback.location ||
          extraFallback.city ||
          extraFallback.state ||
          extraFallback.country ||
          "",
      };

      recruiterProfile = { ...extraFallback };
    }

    const targetEmail = (user && user.email) || emailParam;

    // 3) Jobs and applications for this recruiter
    // Use ownerEmail (same as admin /admin/recruiters list) and also fall back to recruiterEmail
    const jobs = await Job.find({
      $or: [
        { ownerEmail: new RegExp(`^${targetEmail}$`, "i") },
        { recruiterEmail: new RegExp(`^${targetEmail}$`, "i") },
      ],
    })
      .sort({ createdAt: -1 })
      .lean()
      .catch(() => []);

    const jobIds = Array.isArray(jobs) ? jobs.map((j) => String(j._id)) : [];
    const jobObjIds = Array.isArray(jobs) ? jobs.map((j) => j._id) : [];

    // Applications linked to those jobs. We support both `jobId` (string) and `job` (ObjectId) fields.
    const applications = jobIds.length
      ? await Application.find({
          $or: [
            { jobId: { $in: jobIds } },
            { job: { $in: jobObjIds } },
          ],
        })
          .select("_id status jobId job createdAt")
          .lean()
          .catch(() => [])
      : [];

    const numJobs = Array.isArray(jobs) ? jobs.length : 0;

    // Treat approved !== false as "active", approved === false as "closed/pending"
    const numActiveJobs = Array.isArray(jobs)
      ? jobs.filter((j) => j.approved !== false).length
      : 0;
    const numClosedJobs = Math.max(0, numJobs - numActiveJobs);

    const totalApplications = Array.isArray(applications)
      ? applications.length
      : 0;

    // 4) Build recent jobs list for UI with per-job application counts
    const recentJobs =
      Array.isArray(jobs) && jobs.length
        ? jobs.slice(0, 10).map((j) => {
            const idStr = String(j._id);
            const jobApps = Array.isArray(applications)
              ? applications.filter(
                  (a) =>
                    String(a.jobId) === idStr ||
                    String(a.job) === idStr
                )
              : [];
            return {
              id: j._id,
              title: j.title || "",
              location: j.location || "",
              jobType: j.jobType || j.type || "",
              status: j.approved === false ? "Pending approval" : "Active",
              applicationsCount: jobApps.length,
              createdAt: j.createdAt || null,
            };
          })
        : [];

    // 5) Merge everything into a single recruiter payload
    let recruiter = {
      ...user,
      ...(recruiterProfile || {}),
      numJobs,
      numActiveJobs,
      numClosedJobs,
      numApplications: totalApplications,
      recentJobs,
    };

    // 6) Merge extra recruiter profile from recruiters.json again (to be sure)
    try {
      const extra = getRecruiterExtraByEmail(user.email || targetEmail);
      if (extra) {
        recruiter = { ...recruiter, ...extra };
      }
    } catch (e) {
      console.warn("Failed to merge recruiters.json into recruiter details:", e);
    }

    // 7) Normalise companyName field
    if (
      recruiter.companyName === undefined ||
      recruiter.companyName === null ||
      recruiter.companyName === ""
    ) {
      const fallbackCompany =
        recruiter.company ||
        recruiter.company_name ||
        recruiter.organization ||
        recruiter.orgName ||
        "";
      recruiter.companyName = fallbackCompany;
    }

    return res.json({ recruiter });
  } catch (e) {
    console.error("admin recruiter detail error", e);
    return res.status(500).json({ error: "Failed to load recruiter" });
  }
};


router.patch('/admin/recruiters/:email/status', express.json(), updateRecruiterStatus);
router.get('/admin/recruiters/:email', getRecruiterDetails);
router.get('/recruiters/:email', getRecruiterDetails);
router.get('/admin/user/:email', getRecruiterDetails);
router.get('/admin/users/:email', getRecruiterDetails);
router.get('/users/:email', getRecruiterDetails);

export default router;
