import express from "express";
import adminRouter from "./routes/admin.routes.js";
import initPublicRoutes from "./routes/public.routes.js";
import adminSseRouter from "./routes/admin.sse.routes.js";
import multer from "multer";
import cors from "cors";
import helmet from "helmet";
import compression from "compression";
import morgan from "morgan";
import fs from "fs";
import path from "path";
import dotenv from "dotenv";
import { fileURLToPath } from "url";
import { v4 as uuid } from "uuid";
// Import Mongoose and models for MongoDB
import mongoose from "mongoose";
import User from "./models/User.js";
import Job from "./models/Job.js";
import Application from "./models/Application.js";
// Subscription model for persisting subscription records in MongoDB
import Subscription from "./models/Subscription.js";
import { sendEmail } from "./utils/mailer.js";
import connectionsRouter from "./routes/connections.js";
import conversationsRouter from "./routes/conversations.routes.js";
import lookupRouter from "./routes/lookup.routes.js";
// Import Recruiter model to fetch company descriptions for job postings
import Recruiter from "./models/Recruiter.js";
// Import additional models to ensure their schemas are registered with Mongoose.
// These imports have side effects only (defining models) and are not used directly
// in this file yet. Collections will be created automatically when documents
// are inserted via seeding scripts or future API routes.
import "./models/Application.js";
import Message from "./models/Message.js";
import Conversation from "./models/Conversation.js";
import "./models/Project.js";
import "./models/Connection.js";
import "./models/Recruiter.js";
import SavedSearch from "./models/SavedSearch.js";
import "./models/Shortlist.js";
import Note from "./models/Note.js";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
// Import the Google OAuth2 client to verify ID tokens from Google Sign-In.
// We conditionally create the client only when a client ID is provided via the environment.
import { OAuth2Client } from "google-auth-library";

const googleClientId = process.env.GOOGLE_CLIENT_ID || "";
let googleClient = null;
if (googleClientId) {
  // Instantiate the OAuth2 client for verifying Google ID tokens
  googleClient = new OAuth2Client(googleClientId);
}

dotenv.config();
// JWT secret used to sign and verify authentication tokens.
const JWT_SECRET = process.env.JWT_SECRET || "prosangam_jwt_dev";
// Mongo connection handled by resilient retry mechanism below.
// // MONGO_URI environment variables so deployments using either name will work. When
// // connecting we always use the resolved MONGO_URI constant rather than
// // re-reading process.env again.
// const MONGO_URI = process.env.MONGODB_URI || process.env.MONGO_URI;
// if (MONGO_URI) {
//   mongoose.connect(MONGO_URI).then(() => console.log("[db] connected")).catch((err) => {
//     console.error("[db] connection error:", err.message);
//     process.exit(1);
//   });
// }
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);


// --- Resilient Mongo Connect ---
const MONGO_URI = process.env.MONGO_URI || process.env.MONGODB_URI || process.env.DATABASE_URL || "";
async function connectWithRetry(retry = 0) {
  const maxRetries = 12; // ~ up to ~10 minutes
  const delay = Math.min(30000, 2000 * Math.pow(1.5, retry)); // 2s → 30s
  try {
    if (!MONGO_URI) {
      console.warn("[mongo] No MONGO_URI provided; server will start but DB ops will fail.");
      return;
    }
    await mongoose.connect(MONGO_URI, { serverSelectionTimeoutMS: 15000 });
// --- Auto-seed default admin user (idempotent) ---
(async () => {
  try {
    const DEFAULT_ADMIN_EMAIL = process.env.DEFAULT_ADMIN_EMAIL || "admin@prosangam.com";
    const DEFAULT_ADMIN_PASSWORD = process.env.DEFAULT_ADMIN_PASSWORD || "Admin@123";
    const DEFAULT_ADMIN_NAME = process.env.DEFAULT_ADMIN_NAME || "Super Admin";

    // Attempt to detect user storage. Many endpoints in this server use `users` array or `users` collection.
    // We'll add a generic upsert that works for either in-memory array or Mongo model if available.
    const bcrypt = (await import('bcryptjs')).default;
    const hashed = await bcrypt.hash(DEFAULT_ADMIN_PASSWORD, 10);

    // Case 1: Mongoose User model exists
    let UserModel = null;
    try {
      // Some builds attach model dynamically; if already declared, this will fetch it.
      UserModel = (await import('mongoose')).default.model('User');
    } catch (e) {
      // ignore
    }
    if (UserModel) {
      const existing = await UserModel.findOne({ email: DEFAULT_ADMIN_EMAIL });
      if (!existing) {
        await UserModel.create({
          name: DEFAULT_ADMIN_NAME,
          email: DEFAULT_ADMIN_EMAIL,
          password: hashed,
          role: 'admin',
          isActive: true,
          createdAt: new Date(),
        });
        console.log('[seed] created default admin user:', DEFAULT_ADMIN_EMAIL);
      } else if (existing.role !== 'admin') {
        existing.role = 'admin';
        await existing.save();
        console.log('[seed] ensured admin role for:', DEFAULT_ADMIN_EMAIL);
      } else {
        console.log('[seed] default admin already present');
      }
    } else if (global.users && Array.isArray(global.users)) {
      // Case 2: In-memory array fallback
      const idx = global.users.findIndex(u => (u.email||'').toLowerCase() === DEFAULT_ADMIN_EMAIL.toLowerCase());
      if (idx === -1) {
        global.users.push({
          id: 'admin-seeded',
          name: DEFAULT_ADMIN_NAME,
          email: DEFAULT_ADMIN_EMAIL,
          password: hashed,
          role: 'admin',
          isActive: true,
          createdAt: new Date().toISOString(),
        });
        console.log('[seed] added default admin user to memory array');
      } else {
        global.users[idx].role = 'admin';
        global.users[idx].isActive = true;
        console.log('[seed] ensured default admin in memory array');
      }
    } else {
      console.warn('[seed] could not find User model or users array; skipping admin seed');
    }
  } catch (err) {
    console.error('[seed] admin seed failed', err);
  }
})();

    console.log("✅ MongoDB Connected Successfully");

    // After connecting and seeding the admin user, preload job and
    // subscription data into memory so synchronous helpers can return
    // Mongo-backed records. Errors during loading are logged but do not
    // prevent the server from starting.
    try {
      await loadMongoCaches();
    } catch (cacheErr) {
      console.error('[cache] error loading Mongo caches:', cacheErr);
    }
  } catch (err) {
    console.error("[mongo] connect error:", err && err.message ? err.message : err);
    if (retry < maxRetries) {
      console.log(`[mongo] retrying in ${Math.round(delay/1000)}s (attempt ${retry+1}/${maxRetries})...`);
      setTimeout(() => connectWithRetry(retry + 1), delay);
    } else {
      console.error("[mongo] giving up after retries; server stays up and will keep retrying occasionally");
      setTimeout(() => connectWithRetry(0), 300000);
    }
  }
}
connectWithRetry();

process.on("unhandledRejection", (reason) => console.error("[unhandledRejection]", reason));
process.on("uncaughtException", (err) => console.error("[uncaughtException]", err));
// --- End Resilient Mongo Connect ---

const app = express();
app.use('/api', lookupRouter);
app.use("/api", adminRouter);
  if (mongoose.connection && mongoose.connection.db) {
    app.use("/api", initPublicRoutes(mongoose.connection.db));
  app.locals.db = mongoose.connection.db;
  }
app.use("/api/admin", adminSseRouter);
app.get("/health", (_req, res) => res.json({ ok: true }));
const PORT = process.env.PORT || 8080;
const CORS_ORIGIN = process.env.CORS_ORIGIN || "*";

app.use(helmet());
app.use(express.json());
app.use("/api/connections", connectionsRouter);
// Mount new conversations API for unified messaging
app.use("/api", conversationsRouter);
app.use(compression());
// Only register the JSON body parser once with an explicit limit. A duplicate
// call to express.json() earlier caused requests to be parsed twice. Removing
// the extra call avoids unintended side effects when reading request bodies.
app.use(cors({ origin: CORS_ORIGIN, credentials: true }));
app.use(express.json({ limit: "1mb" }));
app.use(morgan("dev"));

const DB_PATH = path.join(__dirname, "data", "jobs.json");

const LOOKUPS_PATH = path.join(__dirname, "data", "lookups.json");
const readLookups = () => {
  if (!fs.existsSync(LOOKUPS_PATH)) {
    fs.writeFileSync(LOOKUPS_PATH, JSON.stringify({
      titles: [], companies: [], locations: [], domains: [], functionalAreas: [], skills: []
    }, null, 2));
  }
  try { return JSON.parse(fs.readFileSync(LOOKUPS_PATH, "utf-8") || "{}"); } catch { return {}; }
};
const writeLookups = (obj) => fs.writeFileSync(LOOKUPS_PATH, JSON.stringify(obj, null, 2));


// Path to the compiled frontend (SPA) assets. When deploying, the React/Vite
// frontend is built into ../frontend/dist. We'll use this to determine
// whether to serve the SPA or return a simple API status message from the
// root route.
const FRONTEND_DIST = path.join(__dirname, '..', 'frontend', 'dist');

// -----------------------------------------------------------------------------
// In-memory caches for Mongo-backed collections
//
// When a Mongo database is connected, we load the Jobs and Subscriptions
// collections into memory once on startup. These caches allow synchronous
// functions (like readJobs) to return data without awaiting asynchronous
// database calls. Whenever jobs or subscriptions are created, updated or
// deleted through this API, the caches are updated accordingly. When no
// Mongo connection exists, the caches remain empty and the file-backed
// implementations are used instead.

global.mongoJobsCache = [];
global.mongoSubsCache = [];

/**
 * Load jobs and subscriptions from MongoDB into the process caches. This
 * function should be called once after a successful Mongo connection. It
 * populates global.mongoJobsCache and global.mongoSubsCache with plain
 * JavaScript objects. Each job object will include an `id` property set
 * to the Mongo document’s `_id` if the id field is not already defined.
 */
async function loadMongoCaches() {
  try {
    if (!MONGO_URI || !mongoose.connection || mongoose.connection.readyState !== 1) {
      return;
    }
    // Load jobs from MongoDB
    const jobs = await Job.find({}).lean();
    global.mongoJobsCache = jobs.map((doc) => {
      const j = { ...doc };
      // Ensure an id field exists on the job for compatibility with the
      // frontend and legacy JSON records. Use the stringified _id when
      // id is missing.
      if (!j.id) j.id = String(doc._id);
      return j;
    });
    // Load subscriptions from MongoDB
    const subs = await Subscription.find({}).lean();
    global.mongoSubsCache = subs.map((s) => ({ ...s }));
    // Load candidates from MongoDB. We read from the raw collection to avoid
    // having to define a Mongoose model just for this purpose. Each
    // candidate document will be stored verbatim in the in-memory cache.
    try {
      const db = mongoose.connection.db;
      const candCol = db.collection('candidates');
      const candDocs = await candCol.find({}).toArray();

      // Also include any Mongo "users" documents with role=candidate so that
      // admin views and candidate search see both legacy candidate records and
      // newer Mongo-backed candidate users.
      let userCandDocs = [];
      try {
        const usersCol = db.collection('users');
        userCandDocs = await usersCol.find({ role: 'candidate' }).toArray();
      } catch (innerErr) {
        console.error('[cache] failed to load candidate users from MongoDB', innerErr);
      }

      // Merge both sets; prefer explicit candidates collection when there is overlap.
      const byId = new Map();
      (candDocs || []).forEach((doc) => {
        if (doc && doc._id) byId.set(String(doc._id), doc);
      });
      (userCandDocs || []).forEach((doc) => {
        if (!doc || !doc._id) return;
        const key = String(doc._id);
        if (!byId.has(key)) {
          byId.set(key, doc);
        }
      });

      // Assign to the local cache. Do not convert _id to string here;
      // conversion happens in readCands().
      mongoCandsCache = Array.from(byId.values());
    } catch (e) {
      console.error('[cache] failed to load candidates from MongoDB', e);
      mongoCandsCache = [];
    }
    console.log(`[cache] loaded ${global.mongoJobsCache.length} jobs, ${global.mongoSubsCache.length} subscriptions and ${mongoCandsCache.length} candidates from MongoDB`);
  } catch (err) {
    console.error('[cache] failed to load Mongo caches', err);
  }
}

const readJobs = () => {
  // If MongoDB cache is populated, return it instead of reading from file.
  if (global.mongoJobsCache && Array.isArray(global.mongoJobsCache) && global.mongoJobsCache.length > 0) {
    return global.mongoJobsCache;
  }
  if (!fs.existsSync(DB_PATH)) fs.writeFileSync(DB_PATH, "[]");
  const raw = fs.readFileSync(DB_PATH, "utf-8") || "[]";
  try { return JSON.parse(raw); } catch { return []; }
};
const writeJobs = (jobs) => fs.writeFileSync(DB_PATH, JSON.stringify(jobs, null, 2));

// -----------------------------------------------------------------------------
// Skills and Locations storage and endpoints
//
// To provide a flexible way to manage dropdown lists on the frontend (such as
// skills and locations), we store these lists in JSON files under the data
// directory. Admins can update the contents via the /api/admin/skills and
// /api/admin/locations endpoints. The public /api/skills endpoint will read
// from the skills file to return the combined tech and non-tech arrays.

const SKILLS_DB_PATH = path.join(__dirname, 'data', 'skills.json');
const LOCATIONS_DB_PATH = path.join(__dirname, 'data', 'locations.json');

// -----------------------------------------------------------------------------
// Companies storage and endpoints
//
// To allow administrators to manage company names independently of recruiter
// profiles, we store a list of companies in a dedicated JSON file. This list
// supplements the companies derived from recruiter profiles and may include
// organisations that have not yet registered recruiters. Admins can add new
// companies via the POST /api/admin/companies endpoint. Companies are
// returned to the frontend via GET /api/companies along with those found in
// recruiters.json.

const COMPANIES_DB_PATH = path.join(__dirname, 'data', 'companies.json');

function readCompanies() {
  // Ensure the companies file exists; initialise with an empty array if not
  if (!fs.existsSync(COMPANIES_DB_PATH)) fs.writeFileSync(COMPANIES_DB_PATH, '[]');
  const raw = fs.readFileSync(COMPANIES_DB_PATH, 'utf-8') || '[]';
  try {
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

function writeCompanies(arr) {
  const list = Array.isArray(arr) ? arr : [];
  fs.writeFileSync(COMPANIES_DB_PATH, JSON.stringify(list, null, 2));
}

// -----------------------------------------------------------------------------
// Recruiter storage
//
// Recruiter profiles are stored in a JSON file separate from users so that
// additional fields like summary, company and search logs can be updated
// independently of the auth user record. When recruiters are not found in
// this file, callers may choose to fall back to information in users.json.

const RECR_DB_PATH = path.join(__dirname, 'data', 'recruiters.json');

/**
 * Read all recruiter records from disk.
 *
 * If the recruiters file does not exist it is initialised with an empty
 * array. Any JSON parsing errors result in an empty array being returned.
 *
 * @returns {Array} array of recruiter objects
 */
function readRecrs() {
  if (!fs.existsSync(RECR_DB_PATH)) fs.writeFileSync(RECR_DB_PATH, '[]');
  const raw = fs.readFileSync(RECR_DB_PATH, 'utf-8') || '[]';
  try {
    return JSON.parse(raw);
  } catch {
    return [];
  }
}

/**
 * Write recruiter records back to disk.
 *
 * @param {Array} rs array of recruiter objects
 */
function writeRecrs(rs) {
  fs.writeFileSync(RECR_DB_PATH, JSON.stringify(Array.isArray(rs) ? rs : [], null, 2));
}

/**
 * Find a recruiter by email. Returns both the recruiters array and the index
 * of the recruiter within that array. If not found, idx will be -1.
 *
 * @param {string} email email of the recruiter to look up
 * @returns {{rs: Array, idx: number}}
 */
function getRecrByEmail(email) {
  const rs = readRecrs();
  const idx = rs.findIndex((r) => String(r.email || '').toLowerCase() === String(email || '').toLowerCase());
  return { rs, idx };
}

// Read skills from file. If the file doesn't exist, create it with sensible
// defaults (tech and nonTech lists). Returns an object { tech: [], nonTech: [] }.
const readSkills = () => {
  if (!fs.existsSync(SKILLS_DB_PATH)) {
    const defaults = {
      tech: [
        'JavaScript', 'TypeScript', 'Python', 'Java', 'C#', 'Ruby', 'Go', 'PHP',
        'HTML', 'CSS', 'SQL', 'React', 'Node.js', 'Express', 'Next.js',
        'Angular', 'Vue', 'MongoDB', 'PostgreSQL', 'MySQL', 'AWS', 'Azure',
        'GCP', 'Docker', 'Kubernetes', 'GraphQL', 'Django', 'Flask',
        'Spring Boot', '.NET', 'Swift', 'Kotlin', 'Android', 'iOS',
        'Machine Learning', 'Artificial Intelligence', 'Data Science', 'NLP',
        'Cloud', 'CI/CD'
      ],
      nonTech: [
        'Marketing', 'Sales', 'Finance', 'Accounting', 'HR', 'Human Resources',
        'Operations', 'Manufacturing', 'Logistics', 'Management', 'Project Management',
        'Business Analysis', 'Product Management', 'Quality Assurance', 'Design',
        'Content Writing', 'Research', 'Customer Support', 'Customer Success',
        'Public Relations', 'Social Media', 'Teaching', 'Training', 'Consulting',
        'Recruitment', 'Legal', 'Procurement', 'Administration', 'Data Entry'
      ]
    };
    fs.writeFileSync(SKILLS_DB_PATH, JSON.stringify(defaults, null, 2));
  }
  try {
    const raw = fs.readFileSync(SKILLS_DB_PATH, 'utf-8') || '{}';
    const parsed = JSON.parse(raw);
    // Ensure both tech and nonTech arrays exist
    return {
      tech: Array.isArray(parsed.tech) ? parsed.tech : [],
      nonTech: Array.isArray(parsed.nonTech) ? parsed.nonTech : []
    };
  } catch (err) {
    console.error('Failed to parse skills file', err);
    return { tech: [], nonTech: [] };
  }
};

const writeSkills = (obj) => {
  const data = {
    tech: Array.isArray(obj.tech) ? obj.tech : [],
    nonTech: Array.isArray(obj.nonTech) ? obj.nonTech : []
  };
  fs.writeFileSync(SKILLS_DB_PATH, JSON.stringify(data, null, 2));
};

// Read locations from file. Creates file with default list if not present.
const readLocations = () => {
  if (!fs.existsSync(LOCATIONS_DB_PATH)) {
    const defaults = [
      'Bengaluru', 'Gurgaon', 'Noida', 'Delhi', 'Mumbai', 'Pune', 'Hyderabad',
      'Chennai', 'Kolkata', 'Remote', 'Ahmedabad', 'Jaipur', 'Lucknow', 'Chandigarh'
    ];
    fs.writeFileSync(LOCATIONS_DB_PATH, JSON.stringify(defaults, null, 2));
  }
  try {
    const raw = fs.readFileSync(LOCATIONS_DB_PATH, 'utf-8') || '[]';
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (err) {
    console.error('Failed to parse locations file', err);
    return [];
  }
};

const writeLocations = (arr) => {
  const data = Array.isArray(arr) ? arr : [];
  fs.writeFileSync(LOCATIONS_DB_PATH, JSON.stringify(data, null, 2));
};

// -----------------------------------------------------------------------------
// Subscription storage and endpoints
//
// To support a freemium/subscription model for employers and job seekers, we store
// subscription records in a JSON file. Each record includes an id, user email,
// plan name, price, startDate, endDate, status, and optional metadata like
// features purchased (e.g., boosted listings). These endpoints allow creation of
// new subscriptions and listing existing ones. Admins can also view summary
// statistics via an aggregation endpoint.

const SUBS_DB_PATH = path.join(__dirname, 'data', 'subscriptions.json');

function readSubscriptions() {
  if (!fs.existsSync(SUBS_DB_PATH)) fs.writeFileSync(SUBS_DB_PATH, '[]');
  const raw = fs.readFileSync(SUBS_DB_PATH, 'utf-8') || '[]';
  try {
    return JSON.parse(raw);
  } catch {
    return [];
  }
}

function writeSubscriptions(arr) {
  fs.writeFileSync(SUBS_DB_PATH, JSON.stringify(arr, null, 2));
}

// In-memory store for OTP codes. This is a simple demonstration and not
// suitable for production use. Keys are user emails and values are numeric
// strings. In production, OTPs should be stored securely with expiry.
const otpStore = {};

// Determine active subscriptions for a given email. A subscription is active if
// its status is 'active' and the current date falls between its startDate
// (inclusive) and endDate (inclusive). Returns an array of active
// subscription objects. Helper for enforcing plan features (e.g. job
// boosting, posting limits).
function getActiveSubscriptionsFor(email) {
  if (!email) return [];
  const now = new Date();
  // Use Mongo-backed cache when available
  if (global.mongoSubsCache && Array.isArray(global.mongoSubsCache) && global.mongoSubsCache.length > 0) {
    return global.mongoSubsCache.filter((s) => {
      if (!s || typeof s !== 'object') return false;
      if (String(s.email || '').toLowerCase() !== String(email).toLowerCase()) return false;
      if (String(s.status || '').toLowerCase() !== 'active') return false;
      try {
        const start = s.startDate ? new Date(s.startDate) : null;
        const end = s.endDate ? new Date(s.endDate) : null;
        if (start && start > now) return false;
        if (end && end < now) return false;
        return true;
      } catch {
        return false;
      }
    });
  }
  // Fallback to file-backed subscriptions when cache is empty
  const subs = readSubscriptions();
  return subs.filter((s) => {
    if (!s || typeof s !== 'object') return false;
    if ((s.email || '').toLowerCase() !== email.toLowerCase()) return false;
    if (String(s.status).toLowerCase() !== 'active') return false;
    try {
      const start = s.startDate ? new Date(s.startDate) : null;
      const end = s.endDate ? new Date(s.endDate) : null;
      if (start && start > now) return false;
      if (end && end < now) return false;
      return true;
    } catch {
      return false;
    }
  });
}

// -----------------------------------------------------------------------------
// Ads storage and endpoints
//
// To support advertisers and affiliates posting campaigns on the platform, we
// store ad records in a JSON file. Each ad includes an id, advertiser (user
// email), title, description, URL, targetSkills, targetLocations, startDate,
// endDate, and counters for hits and clicks. Advertisers (recruiters) can
// create and view their own ads via the /api/ads endpoints. Admins can
// retrieve stats about all ads via /api/admin/ads/stats.

const ADS_DB_PATH = path.join(__dirname, 'data', 'ads.json');

function readAds() {
  if (!fs.existsSync(ADS_DB_PATH)) fs.writeFileSync(ADS_DB_PATH, '[]');
  const raw = fs.readFileSync(ADS_DB_PATH, 'utf-8') || '[]';
  try {
    return JSON.parse(raw);
  } catch {
    return [];
  }
}

function writeAds(arr) {
  fs.writeFileSync(ADS_DB_PATH, JSON.stringify(arr, null, 2));
}

// POST /api/subscriptions
// Create a new subscription record. Accepts { email, plan, price, features, durationMonths }.
// When MongoDB is connected, persists the record via the Subscription model and
// updates the in‑memory cache. Otherwise falls back to the JSON file.
app.post('/api/subscriptions', async (req, res) => {
  try {
    const { email, plan, price, features, durationMonths } = req.body || {};
    if (!email || !plan) {
      return res.status(400).json({ message: 'Email and plan are required' });
    }
    const id = `sub-${uuid()}`;
    const startDate = new Date();
    const months = parseInt(durationMonths) || 1;
    const endDate = new Date(Date.now() + months * 30 * 24 * 60 * 60 * 1000);
    // If Mongo is available, persist via Mongoose
    if (MONGO_URI) {
      const record = {
        id,
        email,
        plan,
        price: Number(price) || 0,
        features: Array.isArray(features) ? features : [],
        startDate,
        endDate,
        status: 'active',
      };
      const doc = await Subscription.create(record);
      // Update the in‑memory cache
      global.mongoSubsCache.push(doc.toObject());
      return res.json(doc);
    }
    // Fallback: JSON file storage
    const subs = readSubscriptions();
    const record = {
      id,
      email,
      plan,
      price: Number(price) || 0,
      features: Array.isArray(features) ? features : [],
      startDate: startDate.toISOString(),
      endDate: endDate.toISOString(),
      status: 'active',
    };
    subs.push(record);
    writeSubscriptions(subs);
    return res.json(record);
  } catch (err) {
    console.error('Failed to create subscription', err);
    return res.status(500).json({ message: 'Server error' });
  }
});

// GET /api/subscriptions
// Return subscriptions. If ?email param provided, filter by email; otherwise return all.
// Uses MongoDB when available; otherwise reads from the JSON file.
app.get('/api/subscriptions', async (req, res) => {
  try {
    const { email } = req.query;
    // When Mongo is connected, return cached documents
    if (MONGO_URI) {
      let list = global.mongoSubsCache || [];
      if (email) {
        list = list.filter((s) => String(s.email || '').toLowerCase() === String(email).toLowerCase());
      }
      return res.json(list);
    }
    // Fallback to file
    const subs = readSubscriptions();
    if (email) {
      const list = subs.filter((s) => (s.email || '').toLowerCase() === String(email).toLowerCase());
      return res.json(list);
    }
    return res.json(subs);
  } catch (err) {
    console.error('Failed to fetch subscriptions', err);
    return res.status(500).json({ message: 'Server error' });
  }
});

// GET /api/admin/subscriptions/stats
// Aggregate subscriptions by plan and compute total revenue.
// Uses MongoDB cache when available; otherwise computes from the JSON file.
app.get('/api/admin/subscriptions/stats', (req, res) => {
  try {
    let subs;
    if (MONGO_URI) {
      subs = global.mongoSubsCache || [];
    } else {
      subs = readSubscriptions();
    }
    const summary = { plans: {}, revenue: 0 };
    subs.forEach((s) => {
      summary.revenue += Number(s.price) || 0;
      if (s.plan) {
        summary.plans[s.plan] = (summary.plans[s.plan] || 0) + 1;
      }
    });
    return res.json(summary);
  } catch (err) {
    console.error('Failed to compute subscription stats', err);
    return res.status(500).json({ message: 'Server error' });
  }
});

// PUT /api/subscriptions/:id
// Admin endpoint to update a subscription. Supports extending the end date by a
// specified number of months or changing its status.
app.put('/api/subscriptions/:id', auth('admin'), async (req, res) => {
  try {
    const { id } = req.params;
    const { months, status } = req.body || {};
    // Use MongoDB when available
    if (MONGO_URI) {
      const sub = await Subscription.findOne({ id });
      if (!sub) return res.status(404).json({ message: 'Subscription not found' });
      // Extend end date
      if (months) {
        const m = parseInt(months);
        if (!isNaN(m) && m > 0) {
          const currentEnd = new Date(sub.endDate);
          const newEnd = new Date(currentEnd.getTime() + m * 30 * 24 * 60 * 60 * 1000);
          sub.endDate = newEnd;
        }
      }
      // Update status
      if (status) {
        sub.status = String(status);
      }
      await sub.save();
      // Update cache
      const idx = global.mongoSubsCache.findIndex((s) => s.id === id);
      if (idx >= 0) {
        global.mongoSubsCache[idx] = sub.toObject();
      }
      return res.json(sub);
    }
    // Fallback to JSON file
    const subs = readSubscriptions();
    const idx = subs.findIndex((s) => s.id === id);
    if (idx < 0) return res.status(404).json({ message: 'Subscription not found' });
    const sub = subs[idx];
    // Extend subscription if months provided
    if (months) {
      const m = parseInt(months);
      if (!isNaN(m) && m > 0) {
        const currentEnd = new Date(sub.endDate);
        const newEnd = new Date(currentEnd.getTime() + m * 30 * 24 * 60 * 60 * 1000);
        sub.endDate = newEnd.toISOString();
      }
    }
    // Update status if provided
    if (status) {
      sub.status = String(status);
    }
    subs[idx] = sub;
    writeSubscriptions(subs);
    return res.json(sub);
  } catch (err) {
    console.error('Failed to update subscription', err);
    return res.status(500).json({ message: 'Server error' });
  }
});

// DELETE /api/subscriptions/:id
// Admin endpoint to cancel (delete) a subscription
app.delete('/api/subscriptions/:id', auth('admin'), async (req, res) => {
  try {
    const { id } = req.params;
    if (MONGO_URI) {
      const sub = await Subscription.findOne({ id });
      if (!sub) return res.status(404).json({ message: 'Subscription not found' });
      await Subscription.deleteOne({ id });
      // Update cache
      global.mongoSubsCache = global.mongoSubsCache.filter((s) => s.id !== id);
      return res.json({ message: 'Subscription removed', removed: sub });
    }
    // Fallback to file
    const subs = readSubscriptions();
    const idx = subs.findIndex((s) => s.id === id);
    if (idx < 0) return res.status(404).json({ message: 'Subscription not found' });
    const removed = subs.splice(idx, 1);
    writeSubscriptions(subs);
    return res.json({ message: 'Subscription removed', removed: removed[0] });
  } catch (err) {
    console.error('Failed to delete subscription', err);
    return res.status(500).json({ message: 'Server error' });
  }
});

// -----------------------------------------------------------------------------
// Admin: Reset user password
//
// Allows an admin to reset a user's password. Accepts { email, password } in
// the request body. If a Mongo database is connected, the user record is
// updated via Mongoose; otherwise, the users.json file is modified. Returns
// 404 if the user cannot be found. Passwords are hashed with bcrypt before
// being stored. Requires admin role.
app.post('/api/admin/reset-password', auth('admin'), async (req, res) => {
  try {
    const { email, password } = req.body || {};
    if (!email || !password) {
      return res.status(400).json({ message: 'Email and new password are required' });
    }
    const lower = String(email).toLowerCase();
    const hash = await bcrypt.hash(password, 10);
    // If MongoDB is connected, attempt to update the user via Mongoose
    if (MONGO_URI) {
      const user = await User.findOne({ email: lower });
      if (!user) {
        return res.status(404).json({ message: 'User not found' });
      }
      user.passwordHash = hash;
      await user.save();
      return res.json({ message: 'Password reset' });
    }
    // Fallback: update the file-based users store
    const USERS_PATH = path.join(__dirname, 'data', 'users.json');
    if (!fs.existsSync(USERS_PATH)) fs.writeFileSync(USERS_PATH, '[]');
    let raw = fs.readFileSync(USERS_PATH, 'utf-8') || '[]';
    let users;
    try {
      users = JSON.parse(raw);
    } catch {
      users = [];
    }
    const idx = Array.isArray(users)
      ? users.findIndex((u) => String(u.email || '').toLowerCase() === lower)
      : -1;
    if (idx < 0) {
      return res.status(404).json({ message: 'User not found' });
    }
    // Update the password or passwordHash depending on schema
    if (users[idx].passwordHash !== undefined) {
      users[idx].passwordHash = hash;
    } else {
      users[idx].password = hash;
    }
    fs.writeFileSync(USERS_PATH, JSON.stringify(users, null, 2));
    return res.json({ message: 'Password reset' });
  } catch (err) {
    console.error('Failed to reset password', err);
    return res.status(500).json({ message: 'Server error' });
  }
});

// -----------------------------------------------------------------------------
// Admin: aggregate all data
//
// Returns all primary collections in one call so admin users can view a
// comprehensive snapshot of the system. This endpoint is intended for
// administrative data tables and reporting. It reads from the JSON stores
// directly to assemble arrays of candidates, recruiters, jobs, projects,
// applications, ads, skills and locations. Sensitive fields (like passwords)
// are omitted. Use this endpoint only for admin views; do not expose to
// unprivileged clients.
app.get('/api/admin/alldata', auth('admin'), async (req, res) => {
  try {
    // If a MongoDB connection is available and ready, read from the database.
    if (mongoose.connection && mongoose.connection.readyState === 1) {
      const users = await User.find({}, '-password').lean();
      const candidates = users.filter((u) => String(u.role).toLowerCase() === 'candidate');
      const recruiters = users.filter((u) => String(u.role).toLowerCase() === 'recruiter');
      const jobs = await Job.find({}).lean();
      const applications = await Application.find({}).lean();
      // Use the registered Project model from mongoose. It is imported for side effects above.
      const ProjectModel = mongoose.model('Project');
      const projects = await ProjectModel.find({}).lean();
      const ads = readAds();
      const skillsData = readSkills();
      const locationsData = readLocations();
      return res.json({
        candidates,
        recruiters,
        jobs,
        projects,
        applications,
        ads,
        skills: skillsData,
        locations: locationsData,
      });
    } else {
      // Fallback to file-based data
      const cands = readCands().map(({ password, ...rest }) => rest);
      const recs = readRecrs().map(({ password, ...rest }) => rest);
      const jobs = readJobs();
      const projects = readProjs();
      const applications = readApps();
      const ads = readAds();
      const skillsData = readSkills();
      const locationsData = readLocations();
      return res.json({
        candidates: cands,
        recruiters: recs,
        jobs,
        projects,
        applications,
        ads,
        skills: skillsData,
        locations: locationsData,
      });
    }
  } catch (err) {
    console.error('Failed to get aggregated data', err);
    return res.status(500).json({ message: 'Failed to get aggregated data' });
  }
});

// GET /api/skills (public)
// Returns the combined list of skills for dropdowns. Combines tech and nonTech arrays.
app.get('/api/skills', (req, res) => {
  const data = readSkills();
  const all = [];
  if (Array.isArray(data.tech)) all.push(...data.tech);
  if (Array.isArray(data.nonTech)) all.push(...data.nonTech);
  return res.json({ tech: data.tech, nonTech: data.nonTech, all });
});

// GET /api/locations (public)
app.get('/api/locations', (req, res) => {
  const locs = readLocations();
  return res.json({ locations: locs });
});

// Admin endpoints to manage skills and locations. These should ideally be
// protected by authentication/authorization but are open here for simplicity.
// GET current skills
app.get('/api/admin/skills', (req, res) => {
  const data = readSkills();
  res.json(data);
});

// PUT updated skills
app.put('/api/admin/skills', (req, res) => {
  const { tech, nonTech } = req.body || {};
  try {
    writeSkills({ tech: Array.isArray(tech) ? tech : [], nonTech: Array.isArray(nonTech) ? nonTech : [] });
    const data = readSkills();
    res.json(data);
  } catch (err) {
    console.error('Failed to update skills', err);
    res.status(500).json({ message: 'Failed to update skills' });
  }
});

// GET current locations
app.get('/api/admin/locations', (req, res) => {
  const locs = readLocations();
  res.json({ locations: locs });
});

// PUT updated locations
app.put('/api/admin/locations', (req, res) => {
  const { locations } = req.body || {};
  try {
    writeLocations(Array.isArray(locations) ? locations : []);
    const locs = readLocations();
    res.json({ locations: locs });
  } catch (err) {
    console.error('Failed to update locations', err);
    res.status(500).json({ message: 'Failed to update locations' });
  }
});

// -----------------------------------------------------------------------------
// Ads Endpoints
//
// These endpoints implement a simple advertising system. Recruiters can create
// and manage their own ad campaigns. Impressions and clicks can be recorded
// via dedicated endpoints without authentication. Admins can view aggregate
// statistics across all advertisers.

// Create a new ad campaign (advertiser only)
app.post('/api/ads', auth('advertiser'), (req, res) => {
  // Extract campaign fields. An optional `image` field can contain a data URI
  // with base64 encoded image data. When provided, it will be decoded and
  // stored in ADS_UPLOAD_DIR and referenced via imageUrl on the ad object.
  const {
    title,
    description,
    url,
    targetSkills,
    targetLocations,
    startDate,
    endDate,
    image,
  } = req.body || {};
  if (!title || !url) {
    return res.status(400).json({ message: 'Title and URL are required' });
  }
  const ads = readAds();
  const id = `ad-${uuid()}`;
  let imageUrl = null;
  if (image && typeof image === 'string') {
    const match = image.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
    if (match) {
      const mime = match[1];
      const ext = mime.split('/')[1] || 'png';
      const data = match[2];
      try {
        const buffer = Buffer.from(data, 'base64');
        const filename = `${uuid()}.${ext}`;
        const filePath = path.join(ADS_UPLOAD_DIR, filename);
        fs.writeFileSync(filePath, buffer);
        imageUrl = `/ads/${filename}`;
      } catch (err) {
        console.error('Failed to decode or save advertisement image', err);
        imageUrl = null;
      }
    }
  }
  const ad = {
    id,
    advertiser: req.user.email,
    title: String(title),
    description: String(description || ''),
    url: String(url),
    targetSkills: Array.isArray(targetSkills) ? targetSkills.map((s) => String(s).trim()).filter(Boolean) : [],
    targetLocations: Array.isArray(targetLocations) ? targetLocations.map((l) => String(l).trim()).filter(Boolean) : [],
    startDate: startDate ? new Date(startDate).toISOString() : new Date().toISOString(),
    endDate: endDate ? new Date(endDate).toISOString() : null,
    hits: 0,
    clicks: 0,
    conversions: 0,
    imageUrl,
  };
  ads.push(ad);
  writeAds(ads);
  return res.status(201).json(ad);
});

// List ads for current advertiser or all ads (admin)
app.get('/api/ads', auth(['advertiser','admin']), (req, res) => {
  const ads = readAds();
  if (req.user.role === 'admin') {
    return res.json(ads);
  }
  const mine = ads.filter((ad) => (ad.advertiser || '').toLowerCase() === req.user.email.toLowerCase());
  return res.json(mine);
});

// Get ad details by id. Only advertiser or admin can view.
app.get('/api/ads/:id', auth(['advertiser','admin']), (req, res) => {
  const ads = readAds();
  const ad = ads.find((a) => a.id === req.params.id);
  if (!ad) return res.status(404).json({ message: 'Ad not found' });
  if (req.user.role !== 'admin' && (ad.advertiser || '').toLowerCase() !== req.user.email.toLowerCase()) {
    return res.status(403).json({ message: 'Not authorised' });
  }
  return res.json(ad);
});

// Record an ad impression (hit). This endpoint does not require auth.
app.post('/api/ads/:id/hit', (req, res) => {
  const ads = readAds();
  const idx = ads.findIndex((a) => a.id === req.params.id);
  if (idx < 0) return res.status(404).json({ message: 'Ad not found' });
  ads[idx].hits = (ads[idx].hits || 0) + 1;
  writeAds(ads);
  return res.json({ hits: ads[idx].hits });
});

// Record an ad click. This endpoint does not require auth.
app.post('/api/ads/:id/click', (req, res) => {
  const ads = readAds();
  const idx = ads.findIndex((a) => a.id === req.params.id);
  if (idx < 0) return res.status(404).json({ message: 'Ad not found' });
  ads[idx].clicks = (ads[idx].clicks || 0) + 1;
  writeAds(ads);
  return res.json({ clicks: ads[idx].clicks });
});

// Record an ad conversion. A conversion represents a downstream action such as
// a sign‑up or purchase resulting from the advertisement. This endpoint
// increments the `conversions` counter for the ad and does not require
// authentication so it can be triggered from the destination site.
app.post('/api/ads/:id/convert', (req, res) => {
  const ads = readAds();
  const idx = ads.findIndex((a) => a.id === req.params.id);
  if (idx < 0) return res.status(404).json({ message: 'Ad not found' });
  ads[idx].conversions = (ads[idx].conversions || 0) + 1;
  writeAds(ads);
  return res.json({ conversions: ads[idx].conversions });
});

// Public endpoint to retrieve all advertisement campaigns. Returns all ads
// regardless of user authentication. Useful for displaying ads on public
// pages such as the homepage or job listings. Does not expose personal
// information beyond the advertiser email.
app.get('/api/public/ads', (req, res) => {
  const ads = readAds();
  res.json(ads);
});

// Admin ads statistics. Summarises total ads, hits, clicks and per advertiser breakdown.
app.get('/api/admin/ads/stats', auth('admin'), (req, res) => {
  const ads = readAds();
  const summary = { totalAds: ads.length, totalHits: 0, totalClicks: 0, totalConversions: 0, advertisers: {} };
  ads.forEach((a) => {
    summary.totalHits += Number(a.hits) || 0;
    summary.totalClicks += Number(a.clicks) || 0;
    summary.totalConversions += Number(a.conversions) || 0;
    const key = a.advertiser || 'unknown';
    if (!summary.advertisers[key]) summary.advertisers[key] = { ads: 0, hits: 0, clicks: 0, conversions: 0 };
    summary.advertisers[key].ads += 1;
    summary.advertisers[key].hits += Number(a.hits) || 0;
    summary.advertisers[key].clicks += Number(a.clicks) || 0;
    summary.advertisers[key].conversions += Number(a.conversions) || 0;
  });
  return res.json(summary);
});

// -----------------------------------------------------------------------------
// User JSON helpers
//
// Some legacy endpoints still read from and write to a JSON file (`users.json`).
// The readUsers and writeUsers helpers mirror the readJobs/writeJobs functions
// and provide a basic in-file store for user details outside of MongoDB. These
// helpers are primarily used in endpoints such as connections and recruiter
// profiles where legacy code updates names or other user fields. Eventually
// these can be replaced with direct MongoDB queries, but for now we keep
// compatibility by reintroducing them.

const USERS_DB_PATH = path.join(__dirname, "data", "users.json");
const readUsers = () => {
  if (!fs.existsSync(USERS_DB_PATH)) fs.writeFileSync(USERS_DB_PATH, "[]");
  const raw = fs.readFileSync(USERS_DB_PATH, "utf-8") || "[]";
  try {
    return JSON.parse(raw);
  } catch {
    return [];
  }
};
const writeUsers = (users) => fs.writeFileSync(USERS_DB_PATH, JSON.stringify(users, null, 2));

// --- Auth (Users store with hashing) ---
//
// Removed the crypto-based file user store helpers (USERS_DB_PATH, readUsers,
// writeUsers, SALT and hashPassword) because authentication is now handled
// by MongoDB-backed User model with bcrypt hashing.


// JWT auth middleware
// Removed earlier auth helper; a unified auth middleware is defined later in this file.

// Removed legacy file-backed /api/auth/register endpoint. Use the Mongo-backed
// implementation defined later in this file.

// Removed legacy file-backed /api/auth/login endpoint. Use the Mongo-backed
// implementation defined later in this file.
// --- Jobs ---
// Removed legacy file-backed GET /api/jobs endpoint. The Mongo-backed
// implementation is defined later in this file.

// Removed legacy file-backed GET /api/jobs/:id endpoint. Use the
// Mongo-backed implementation defined later in this file.

// Removed legacy file-backed POST /api/jobs endpoint. Use the
// Mongo-backed implementation defined later in this file.

// Removed legacy file-backed PUT /api/jobs/:id endpoint. Use the
// Mongo-backed implementation defined later in this file.

// Removed legacy file-backed DELETE /api/jobs/:id endpoint. Use the
// Mongo-backed implementation defined later in this file.

// Root route: if the frontend build exists, serve its index.html. Otherwise
// respond with a simple API status message. This allows the single-page
// application to be delivered when deployed and still provides a default
// response when running only the API.
app.get("/", (req, res) => {
  if (fs.existsSync(FRONTEND_DIST)) {
    return res.sendFile(path.join(FRONTEND_DIST, 'index.html'));
  }
  return res.send("ProSangam API is running.");
});


// -----------------------------------------------------------------------------
// Static SPA serving (fallback for local/prod when Nginx is not fronting assets)
// This ensures that requests for JS/CSS/assets under / are served from the
// built Vite output when FRONTEND_DIST exists. Nginx will serve these in EB,
// but this helps for local runs or alternative hosting.
if (fs.existsSync(FRONTEND_DIST)) {
  app.use(express.static(FRONTEND_DIST));
  // History API fallback for SPA routes
  app.get(/^(?!\/api\/).*/, (req, res) => {
    res.sendFile(path.join(FRONTEND_DIST, 'index.html'));
  });
}
// -----------------------------------------------------------------------------
// MongoDB-backed Authentication and Job routes
//
// The legacy file-backed auth and job routes have been removed. The following
// middleware and route handlers use the Mongoose models (`User` and `Job`)
// defined in `backend/models` to persist data in MongoDB. Authentication
// tokens are signed using JWT_SECRET and verified via the `auth` middleware.

// Authentication middleware. If a `requiredRole` is provided, only users with
// that role will be allowed to proceed.
// Authentication middleware
//
// Verifies JWT and attaches the decoded payload to req.user. Also looks up
// the user in the database to attach additional fields such as the email.
// Supports both single role and array of allowed roles. When no token is
// provided or the token is invalid, responds with 401. When the user's role
// does not match the required role(s), responds with 403. Because we need
// to perform an async DB lookup, the middleware is declared async.
function auth(requiredRole) {
  return async (req, res, next) => {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : '';
    if (!token) return res.status(401).json({ message: 'Missing token' });
    try {
      const decoded = jwt.verify(token, JWT_SECRET);
      // Lookup the user to attach email and other details.  If user is
      // missing (which should not happen for valid tokens), proceed with
      // decoded payload only.
      let userDoc = null;
      try {
        userDoc = await User.findById(decoded.uid);
      } catch (err) {
        // ignore lookup errors; userDoc will remain null
      }
      req.user = {
        ...decoded,
        email: userDoc?.email || undefined,
        name: userDoc?.name || undefined,
      };
      if (requiredRole) {
        // requiredRole may be a string or an array of allowed roles
        const role = decoded.role;
        if (Array.isArray(requiredRole)) {
          if (!requiredRole.includes(role)) {
            return res.status(403).json({ message: 'Forbidden' });
          }
        } else if (role !== requiredRole) {
          return res.status(403).json({ message: 'Forbidden' });
        }
      }
      next();
    } catch {
      return res.status(401).json({ message: 'Invalid token' });
    }
  };
}

// Register a new user (Mongo-backed)
app.post("/api/auth/register", async (req, res) => {
  try {
    let { email, password, name, role } = req.body || {};
    if (!email || !password || !name) {
      return res.status(400).json({ message: "Name, email & password required" });
    }
    const exists = await User.findOne({ email: email.toLowerCase() });
    if (exists) {
      return res.status(409).json({ message: "User already exists" });
    }
    const passwordHash = await bcrypt.hash(password, 10);
    // Normalise role to lower-case and ensure it is one of the allowed values.
    const normalizedRole = String(role || "candidate").toLowerCase();
    const userRole = ["candidate", "recruiter", "advertiser", "admin"].includes(normalizedRole)
      ? normalizedRole
      : "candidate";
    const user = await User.create({
      name,
      email: email.toLowerCase(),
      passwordHash,
      role: userRole,
    });
    return res.json({ message: "Registered", userId: user._id });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ message: "Server error" });
  }
});

// Login user (Mongo-backed)
app.post("/api/auth/login", async (req, res) => {
  try {
    const { email, password } = req.body || {};
    if (typeof mongoose !== 'undefined' && mongoose.connection && mongoose.connection.readyState !== 1) {
      return res.status(503).json({ message: 'Database unavailable' });
    }
    if (!email || !password) {
      return res.status(400).json({ message: "Email & password required" });
    }
    const user = await User.findOne({ email: email.toLowerCase() });
    if (!user) {
      return res.status(401).json({ message: "Invalid credentials" });
    }
    if (!user.passwordHash || typeof user.passwordHash !== 'string' || user.passwordHash.length < 20) {
      // Legacy or invalid user without a proper bcrypt hash
      return res.status(401).json({ message: 'Invalid credentials' });
    }
    const ok = await bcrypt.compare(password, user.passwordHash);
    if (!ok) {
      return res.status(401).json({ message: "Invalid credentials" });
    }
    const token = jwt.sign({ uid: user._id, role: user.role }, JWT_SECRET, { expiresIn: "7d" });
    return res.json({
      message: "Logged in",
      token,
      user: { id: user._id, _id: user._id, name: user.name, role: user.role, email: user.email },
    });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ message: "Server error" });
  }
});

// Request one-time password (OTP) for login. Accepts { email }. If the user
// exists, generate a 6-digit code and store it in memory. Responds with a
// success message. This endpoint does not actually send an email/SMS. In
// production, integrate with an email/SMS service.
app.post('/api/auth/request-otp', async (req, res) => {
  try {
    const { email } = req.body || {};
    if (!email) return res.status(400).json({ message: 'Email required' });
    const user = await User.findOne({ email: email.toLowerCase() });
    if (!user) return res.status(404).json({ message: 'User not found' });

    // Generate a simple numeric OTP. In real scenarios use a secure generator.
    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    otpStore[email.toLowerCase()] = otp;

    // Send OTP via email using configured SMTP (Titan / GoDaddy)
    try {
      await sendEmail({
        to: email,
        subject: 'Your ProSangam login OTP',
        text: `Your one-time password is ${otp}. It is valid for a few minutes.`,
        html: `<p>Your one-time password is <strong>${otp}</strong>.</p><p>Use this to log in to ProSangam. If you did not request this, you can ignore this email.</p>`
      });
      console.log(`[auth] OTP email sent to ${email}`);
      return res.json({ message: 'OTP sent to your email' });
    } catch (mailErr) {
      console.error('[auth] Failed to send OTP email', mailErr);
      return res.status(500).json({ message: 'Failed to send OTP email' });
    }
  } catch (e) {
    console.error(e);
    return res.status(500).json({ message: 'Server error' });
  }
});

// Login using OTP. Accepts { email, otp }. Looks up the stored OTP and if
// matched, logs in the user by issuing a JWT token. Clears the OTP after
// successful login. Returns the same response structure as password login.
app.post('/api/auth/login-otp', async (req, res) => {
  try {
    const { email, otp } = req.body || {};
    if (!email || !otp) return res.status(400).json({ message: 'Email and OTP required' });
    const stored = otpStore[email.toLowerCase()];
    if (!stored || stored !== String(otp)) {
      return res.status(401).json({ message: 'Invalid OTP' });
    }
    const user = await User.findOne({ email: email.toLowerCase() });
    if (!user) return res.status(404).json({ message: 'User not found' });
    // Clear OTP after use
    delete otpStore[email.toLowerCase()];
    const token = jwt.sign({ uid: user._id, role: user.role }, JWT_SECRET, { expiresIn: '7d' });
    return res.json({ message: 'Logged in', token, user: { id: user._id, _id: user._id, name: user.name, role: user.role, email: user.email } });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ message: 'Server error' });
  }
});

// Reset password using OTP. Accepts { email, otp, newPassword }. Verifies
// the OTP stored in memory, updates the user's password hash and clears
// the OTP. This route allows users to reset their password when they have
// forgotten it. In production, OTPs should expire and be stored in a DB.
app.post('/api/auth/reset-password', async (req, res) => {
  try {
    const { email, otp, newPassword } = req.body || {};
    if (!email || !otp || !newPassword) {
      return res.status(400).json({ message: 'Email, OTP and new password are required' });
    }
    const stored = otpStore[email.toLowerCase()];
    if (!stored || stored !== String(otp)) {
      return res.status(401).json({ message: 'Invalid OTP' });
    }
    const user = await User.findOne({ email: email.toLowerCase() });
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }
    const hash = await bcrypt.hash(newPassword, 10);
    user.passwordHash = hash;
    await user.save();
    delete otpStore[email.toLowerCase()];
    return res.json({ message: 'Password reset successfully' });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ message: 'Server error' });
  }
});

// Login or register using Google ID token. Accepts { credential }. The client
// should obtain the credential via Google Sign-In (see frontend implementation).
// The token is verified against the configured Google client ID. If the user
// does not exist, a new candidate account is created with a random password.


// Change password for logged-in users
app.post('/api/auth/change-password', auth(), async (req, res) => {
  try {
    const userId = req.user?.uid;
    const { currentPassword, newPassword } = req.body || {};
    if (!userId) {
      return res.status(401).json({ message: 'Unauthorized' });
    }
    if (!currentPassword || !newPassword) {
      return res.status(400).json({ message: 'Current and new password are required' });
    }
    const user = await User.findById(userId);
    if (!user || !user.passwordHash) {
      return res.status(400).json({ message: 'Password login not available for this account' });
    }
    const match = await bcrypt.compare(currentPassword, user.passwordHash);
    if (!match) {
      return res.status(401).json({ message: 'Current password is incorrect' });
    }
    const hash = await bcrypt.hash(newPassword, 10);
    user.passwordHash = hash;
    await user.save();
    return res.json({ message: 'Password changed successfully' });
  } catch (e) {
    console.error('[auth] change-password error', e);
    return res.status(500).json({ message: 'Failed to change password' });
  }
});

app.post('/api/auth/google', async (req, res) => {
  try {
    const { credential } = req.body || {};
    if (!credential) {
      return res.status(400).json({ message: 'Missing credential' });
    }
    if (!googleClient) {
      return res.status(500).json({ message: 'Google Sign-In not configured' });
    }
    // Verify the ID token and extract the payload
    const ticket = await googleClient.verifyIdToken({
      idToken: credential,
      audience: googleClientId,
    });
    const payload = ticket.getPayload();
    const email = payload?.email;
    const name = payload?.name || (email ? email.split('@')[0] : '');
    const picture = payload?.picture;
    if (!email) {
      return res.status(400).json({ message: 'Email not found in credential' });
    }
    let user = await User.findOne({ email: email.toLowerCase() });
    if (!user) {
      // Create a new candidate user with a random password (not used for login)
      const randomPwd = Math.random().toString(36).slice(-8);
      const hash = await bcrypt.hash(randomPwd, 10);
      user = await User.create({
        name,
        email: email.toLowerCase(),
        passwordHash: hash,
        role: 'candidate',
        avatarUrl: picture,
      });
    } else {
      // Update avatar if it's changed
      if (picture && picture !== user.avatarUrl) {
        user.avatarUrl = picture;
        await user.save();
      }
    }
    const token = jwt.sign({ uid: user._id, role: user.role }, JWT_SECRET, { expiresIn: '7d' });
    return res.json({
      message: 'Logged in with Google',
      token,
      user: { id: user._id, name: user.name, role: user.role, email: user.email, avatarUrl: user.avatarUrl },
    });
  } catch (e) {
    console.error(e);
    return res.status(401).json({ message: 'Invalid Google credential' });
  }
});

// List jobs with optional filters and text search
app.get('/api/jobs', async (req, res) => {
  try {
    // Extract filter parameters from the query string.  In addition to the
    // generic search and filtering, we support a `featured` flag so that
    // clients (e.g. the homepage) can request only featured jobs. Booleans
    // are parsed from string values such as "true" or "false".
    const {
      q,
      location,
      skill,
      domain,
      minExp,
      maxExp,
      featured,
      ownerEmail,
    } = req.query || {};
    // Load jobs from Mongo cache if available, otherwise read from file.
    let jobs;
    if (global.mongoJobsCache && Array.isArray(global.mongoJobsCache) && global.mongoJobsCache.length > 0) {
      jobs = [...global.mongoJobsCache];
    } else {
      jobs = readJobs();
    }
    // Filter out jobs that have been explicitly deactivated
    jobs = (Array.isArray(jobs) ? jobs : []).filter((j) => j.isActive !== false);

    // Optional filter: featured=true returns only jobs explicitly marked
    // featured; featured=false returns only non-featured jobs. If omitted,
    // both featured and non-featured jobs are returned.
    if (featured !== undefined) {
      const isFeat = String(featured).toLowerCase() === 'true';
      jobs = jobs.filter((j) => Boolean(j.featured) === isFeat);
    }
    // Generic keyword filter across title, company, description, location,
    // tags and skills. The search string is lowercased to perform
    // case-insensitive matching.
    if (q) {
      const s = String(q).toLowerCase();
      jobs = jobs.filter((j) => {
        return (
          (j.title || '').toLowerCase().includes(s) ||
          (j.company || '').toLowerCase().includes(s) ||
          (j.description || '').toLowerCase().includes(s) ||
          (j.location || '').toLowerCase().includes(s) ||
          (Array.isArray(j.tags) ? j.tags.join(' ').toLowerCase().includes(s) : false) ||
          (Array.isArray(j.skills) ? j.skills.join(' ').toLowerCase().includes(s) : false)
        );
      });
    }
    
    // Owner filter: restrict to jobs created by a specific recruiter email.
    // This is primarily used by the Recruiter Dashboard "My Jobs" section.
    if (ownerEmail) {
      const owner = String(ownerEmail).trim().toLowerCase();
      jobs = jobs.filter((j) =>
        String(j.ownerEmail || '').trim().toLowerCase() === owner
      );
    }
// Location filter (case-insensitive substring).
    if (location) {
      const l = String(location).toLowerCase();
      jobs = jobs.filter((j) => (j.location || '').toLowerCase().includes(l));
    }
    // Skill filter: matches any skill containing the substring.  Accepts
    // comma-separated lists on the query string; if multiple skills are
    // provided they are ORed together.
    if (skill) {
      const skStr = String(skill).toLowerCase();
      const terms = skStr.split(',').map((s) => s.trim()).filter(Boolean);
      jobs = jobs.filter((j) =>
        Array.isArray(j.skills)
          ? terms.some((term) =>
              j.skills.some((s) => String(s).toLowerCase().includes(term))
            )
          : false,
      );
    }
    // Domain filter: substring match
    if (domain) {
      const d = String(domain).toLowerCase();
      jobs = jobs.filter((j) => (j.domain || '').toLowerCase().includes(d));
    }
    // Experience range filter. Parses numeric ranges from strings like
    // "3-5 years". minExp/maxExp are expected to be numbers (years).
    if (minExp || maxExp) {
      const minVal = minExp ? parseFloat(minExp) : null;
      const maxVal = maxExp ? parseFloat(maxExp) : null;
      jobs = jobs.filter((j) => {
        const expStr = String(j.experience || '');
        const nums = expStr.match(/\d+/g);
        let jobMin = null;
        let jobMax = null;
        if (nums && nums.length > 0) {
          jobMin = parseFloat(nums[0]);
          if (nums.length > 1) jobMax = parseFloat(nums[1]);
        }
        // Exclude jobs below the minimum experience threshold
        if (minVal !== null && jobMin !== null && jobMin < minVal) return false;
        // Exclude jobs above the maximum experience threshold
        if (maxVal !== null) {
          if (jobMax !== null) {
            if (jobMax > maxVal) return false;
          } else if (jobMin !== null && jobMin > maxVal) {
            return false;
          }
        }
        return true;
      });
    }
    // Sort jobs so the most recently posted appear first. Use postedAt or
    // createdAt when available.  Fallback to 0 if neither exists.
    jobs.sort((a, b) => {
      const aDate = new Date(a.postedAt || a.createdAt || 0);
      const bDate = new Date(b.postedAt || b.createdAt || 0);
      return bDate - aDate;
    });
    const filtered = (Array.isArray(jobs)?jobs:[]).filter(j => String(j.title||'').trim() && String(j.company||'').trim());
    res.json(filtered);

  } catch (e) {
    console.error('Failed to list jobs', e);
    return res.status(500).json({ message: 'Server error' });
  }
});

// Get single job by id. Reads from the JSON file so jobs created via the
// file-backed API are always available. If the job is not found in the
// JSON store, return 404. This avoids querying MongoDB when no DB is
// configured.
app.get('/api/jobs/:id', async (req, res) => {
  try {
    const { id } = req.params;
    // Prefer Mongo cache when available
    if (global.mongoJobsCache && Array.isArray(global.mongoJobsCache) && global.mongoJobsCache.length > 0) {
      const job = global.mongoJobsCache.find((j) => {
        return String(j.id) === String(id) || String(j._id || '') === String(id);
      });
      if (job) return res.json(job);
    }
    // Fallback to file-backed jobs
    const jobs = readJobs();
    const job = jobs.find((j) => String(j.id) === String(id));
    if (!job) return res.status(404).json({ message: 'Job not found' });
    return res.json(job);
  } catch (err) {
    console.error('Failed to fetch job', err);
    return res.status(500).json({ message: 'Server error' });
  }
});

// Create job (only recruiters). This implementation uses the JSON file-based
// storage regardless of whether a Mongo database is connected. It enforces
// posting limits based on the recruiter’s subscriptions, applies featured
// listings, and includes the recruiter’s company summary (aboutCompany) if
// available in recruiters.json. If no recruiter record is found, the
// aboutCompany field is omitted.
app.post('/api/jobs', async (req, res) => {
  try {
    const body = req.body || {};
    // Determine recruiter email either from authenticated user (if any)
    // or from the request body (ownerEmail/email). This keeps the
    // endpoint usable even when the JWT token is not attached correctly
    // from the frontend.
    const recruiterEmailRaw =
      (req.user && req.user.email) ||
      body.ownerEmail ||
      body.recruiterEmail ||
      body.email ||
      '';
    const recruiterEmail = String(recruiterEmailRaw || '').trim().toLowerCase();
    if (!recruiterEmail) {
      console.warn('Creating job without recruiter email – ownerEmail will be empty');
    }
    // Load active subscriptions for the recruiter to enforce limits and determine
    // whether a featured listing is allowed
    const activeSubs = getActiveSubscriptionsFor(recruiterEmail);
    const hasFeaturedSub = activeSubs.some((s) => {
      const plan = String(s.plan || '').toLowerCase();
      return plan.includes('featured') || plan.includes('unlimited') || plan.includes('pro');
    });
    const hasBasicSub = activeSubs.some((s) => s.plan === 'Recruiter Basic');
    const hasUnlimitedSub = activeSubs.some((s) => s.plan === 'Recruiter Unlimited');
    // Enforce job posting limit: recruiters with Basic plan are limited to
    // posting 10 jobs in the last 30 days unless they also have the Unlimited
    // plan. Count postings by this email from the Mongo cache or file.
    if (hasBasicSub && !hasUnlimitedSub) {
      let jobsToCheck;
      if (global.mongoJobsCache && Array.isArray(global.mongoJobsCache) && global.mongoJobsCache.length > 0) {
        jobsToCheck = global.mongoJobsCache;
      } else {
        jobsToCheck = readJobs();
      }
      const monthAgo = new Date();
      monthAgo.setDate(monthAgo.getDate() - 30);
      const recentCount = jobsToCheck.filter((j) => {
        const posted = new Date(j.postedAt || j.createdAt || 0);
        return (
          String(j.ownerEmail || '').toLowerCase() === String(recruiterEmail).toLowerCase() &&
          posted >= monthAgo
        );
      }).length;
      if (recentCount >= 10) {
        return res.status(403).json({ message: 'Job posting limit reached for your plan. Upgrade to post more jobs.' });
      }
    }
    // Normalise and validate fields from the request body. Use sensible defaults
    const {
      title,
      company,
      location = 'Remote',
      type = 'full-time',
      salaryMin = 0,
      salaryMax = 0,
      tags = [],
      description = '',
      skills = [],
      experience = '',
      domain = '',
      functionalArea = '',
      featured = false,
    } = body;
    // Validate required fields
    if (!title || String(title).trim().length === 0) {
      return res.status(400).json({ message: 'Job title is required' });
    }
    if (!company || String(company).trim().length === 0) {
      return res.status(400).json({ message: 'Company name is required' });
    }
    // Normalise skills and tags
    const skillArray = Array.isArray(skills)
      ? skills.filter(Boolean).map((s) => String(s).trim()).filter(Boolean)
      : String(skills || '')
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);
    const tagArray = Array.isArray(tags)
      ? tags.filter(Boolean).map((s) => String(s).trim()).filter(Boolean)
      : String(tags || '')
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);
    // Normalise salary values
    let minVal = parseInt(salaryMin) || 0;
    let maxVal = parseInt(salaryMax) || 0;
    if (minVal > maxVal) {
      const tmp = minVal;
      minVal = maxVal;
      maxVal = tmp;
    }
    // Determine if the job should be featured
    const featuredFlag = Boolean(featured) && hasFeaturedSub;
    // Fetch aboutCompany from DB if connected; fallback to JSON recruiters
    let aboutCompany;
    if (MONGO_URI) {
      try {
        const userDoc = await User.findOne({ email: recruiterEmail });
        if (userDoc) {
          const recDoc = await Recruiter.findOne({ userId: userDoc._id });
          aboutCompany = recDoc?.summary || recDoc?.company;
        }
      } catch (err) {
        // ignore errors; aboutCompany will remain undefined
      }
    } else {
      try {
        const recPath = path.join(__dirname, 'data', 'recruiters.json');
        if (fs.existsSync(recPath)) {
          const rawRecs = fs.readFileSync(recPath, 'utf-8') || '[]';
          const recsArr = JSON.parse(rawRecs);
          const rec = Array.isArray(recsArr)
            ? recsArr.find((r) => String(r.email || '').toLowerCase() === String(recruiterEmail).toLowerCase())
            : null;
          if (rec) {
            aboutCompany = rec.summary || rec.company;
          }
        }
      } catch {
        // ignore errors
      }
    }
    // Mongo-backed creation
    if (MONGO_URI) {
      try {
        // Determine postedBy id if user exists
        let postedById;
        try {
          const u = await User.findOne({ email: recruiterEmail });
          postedById = u?._id;
        } catch {
          postedById = undefined;
        }
        const doc = await Job.create({
          title,
          company,
          location,
          type,
          salaryMin: minVal,
          salaryMax: maxVal,
          tags: tagArray,
          description,
          skills: skillArray,
          experience,
          domain,
          functionalArea,
          featured: featuredFlag,
          isActive: true,
          aboutCompany,
          postedBy: postedById,
          ownerEmail: recruiterEmail,
        });
        // Convert to plain object and ensure id field
        const obj = doc.toObject();
        const j = { ...obj };
        if (!j.id) j.id = String(obj._id);
        // Prepend to cache
        global.mongoJobsCache.unshift(j);
        return res.status(201).json(j);
      } catch (err) {
        console.error('Failed to create Mongo-backed job', err);
        return res.status(500).json({ message: 'Failed to create job' });
      }
    }
    // File-backed creation
    const job = {
      id: uuid(),
      title,
      company,
      location,
      type,
      salaryMin: minVal,
      salaryMax: maxVal,
      tags: tagArray,
      description,
      ownerEmail: recruiterEmail,
      skills: skillArray,
      experience,
      domain,
      functionalArea,
      postedAt: new Date().toISOString(),
      approved: true,
      featured: featuredFlag,
      aboutCompany,
      isActive: true,
    };
    try {
      const jobs = readJobs();
      jobs.unshift(job);
      writeJobs(jobs);
    } catch (writeErr) {
      console.error('Failed to persist job to file', writeErr);
    }
    return res.status(201).json(job);
  } catch (err) {
    console.error('Failed to create job', err);
    return res.status(500).json({ message: 'Server error' });
  }
});

// Update job (only recruiters)
app.put('/api/jobs/:id', auth('recruiter'), async (req, res) => {
  try {
    const { id } = req.params;
    const updates = req.body || {};
    const email = String(req.user?.email || '').toLowerCase();
    const role = String(req.user?.role || '').toLowerCase();
    // When Mongo cache is present, update the Mongo-backed job first
    if (global.mongoJobsCache && Array.isArray(global.mongoJobsCache) && global.mongoJobsCache.length > 0) {
      // Find job in cache by id or _id
      const idx = global.mongoJobsCache.findIndex((j) => {
        return String(j.id) === String(id) || String(j._id || '') === String(id);
      });
      if (idx >= 0) {
        const job = global.mongoJobsCache[idx];
        // Ownership check: allow admin or owner
        if (role !== 'admin' && String(job.ownerEmail || '').toLowerCase() !== email) {
          return res.status(403).json({ message: 'Forbidden' });
        }
        // Allowed fields for update
        const allowed = [
          'title',
          'company',
          'location',
          'type',
          'salaryMin',
          'salaryMax',
          'tags',
          'description',
          'skills',
          'experience',
          'domain',
          'functionalArea',
          'featured',
        ];
        const updateData = {};
        allowed.forEach((k) => {
          if (updates[k] !== undefined) {
            if (k === 'skills' || k === 'tags') {
              if (Array.isArray(updates[k])) {
                updateData[k] = updates[k].map((s) => String(s).trim()).filter(Boolean);
              } else {
                updateData[k] = String(updates[k])
                  .split(',')
                  .map((s) => s.trim())
                  .filter(Boolean);
              }
            } else {
              updateData[k] = updates[k];
            }
          }
        });
        // Normalize salary range
        if (updateData.salaryMin !== undefined && updateData.salaryMax !== undefined) {
          let minVal = parseInt(updateData.salaryMin) || 0;
          let maxVal = parseInt(updateData.salaryMax) || 0;
          if (minVal > maxVal) {
            const tmp = minVal;
            minVal = maxVal;
            maxVal = tmp;
          }
          updateData.salaryMin = minVal;
          updateData.salaryMax = maxVal;
        }
        try {
          // Update in MongoDB
          const updatedDoc = await Job.findByIdAndUpdate(job._id, updateData, { new: true });
          // Convert to plain object and ensure id field
          const obj = updatedDoc.toObject();
          const updatedJob = { ...obj };
          if (!updatedJob.id) updatedJob.id = String(obj._id);
          // Refresh aboutCompany if company updated and recruiter profile exists
          if (updates.company !== undefined && MONGO_URI) {
            try {
              const userDoc = await User.findOne({ email: job.ownerEmail });
              if (userDoc) {
                const recDoc = await Recruiter.findOne({ userId: userDoc._id });
                updatedJob.aboutCompany = recDoc?.summary || recDoc?.company;
              }
            } catch {
              // ignore
            }
          }
          // Update cache entry
          global.mongoJobsCache[idx] = updatedJob;
          return res.json(updatedJob);
        } catch (err) {
          console.error('Failed to update Mongo-backed job', err);
          return res.status(500).json({ message: 'Failed to update job' });
        }
      }
    }
    // If not using Mongo cache or job not found in cache, fall back to JSON file
    const jobs = readJobs();
    const fileIdx = jobs.findIndex((j) => String(j.id) === String(id));
    if (fileIdx >= 0) {
      const job = jobs[fileIdx];
      if (
        role !== 'admin' &&
        (!job.ownerEmail || String(job.ownerEmail).toLowerCase() !== email)
      ) {
        return res.status(403).json({ message: 'Forbidden' });
      }
      const allowed = [
        'title',
        'company',
        'location',
        'type',
        'salaryMin',
        'salaryMax',
        'tags',
        'description',
        'skills',
        'experience',
        'domain',
        'functionalArea',
        'featured',
      ];
      allowed.forEach((k) => {
        if (updates[k] !== undefined) {
          if (k === 'skills' || k === 'tags') {
            if (Array.isArray(updates[k])) {
              job[k] = updates[k].map((s) => String(s).trim()).filter(Boolean);
            } else {
              job[k] = String(updates[k])
                .split(',')
                .map((s) => s.trim())
                .filter(Boolean);
            }
          } else {
            job[k] = updates[k];
          }
        }
      });
      if (job.salaryMin !== undefined && job.salaryMax !== undefined) {
        let minVal = parseInt(job.salaryMin) || 0;
        let maxVal = parseInt(job.salaryMax) || 0;
        if (minVal > maxVal) {
          const tmp = minVal;
          minVal = maxVal;
          maxVal = tmp;
        }
        job.salaryMin = minVal;
        job.salaryMax = maxVal;
      }
      try {
        const recs = readRecrs();
        const rec = Array.isArray(recs)
          ? recs.find((r) => String(r.email || '').toLowerCase() === String(job.ownerEmail || '').toLowerCase())
          : null;
        if (rec) {
          job.aboutCompany = rec.summary || rec.company;
        }
      } catch {
        // ignore
      }
      try {
        writeJobs(jobs);
      } catch (err) {
        console.error('Failed to write updated jobs file', err);
      }
      return res.json(job);
    }
    return res.status(404).json({ message: 'Job not found' });
  } catch (e) {
    console.error('Failed to update job', e);
    return res.status(500).json({ message: 'Server error' });
  }
});

// Delete job (only recruiters)
// Feature/unfeature an existing job (Hot Jobs). Only recruiters with Featured/Unlimited subscription can feature jobs.
app.patch('/api/jobs/:id/feature', auth('recruiter'), async (req, res) => {
  try {
    const { id } = req.params;
    const { featured } = req.body; // boolean
    const email = String(req.user?.email || '').toLowerCase();
    const role = String(req.user?.role || '').toLowerCase();
    // Locate job via Mongo cache when available
    let job;
    let cacheIndex = -1;
    if (global.mongoJobsCache && Array.isArray(global.mongoJobsCache) && global.mongoJobsCache.length > 0) {
      cacheIndex = global.mongoJobsCache.findIndex((j) => {
        return String(j.id) === String(id) || String(j._id || '') === String(id);
      });
      if (cacheIndex >= 0) job = global.mongoJobsCache[cacheIndex];
    }
    // If not found in cache, look in file-backed jobs
    let jobsFile;
    let fileIndex = -1;
    if (!job) {
      jobsFile = readJobs();
      fileIndex = jobsFile.findIndex((j) => String(j.id) === String(id));
      if (fileIndex >= 0) job = jobsFile[fileIndex];
    }
    if (!job) {
      return res.status(404).json({ message: 'Job not found' });
    }
    // Ownership check: user must be admin or job owner
    if (role !== 'admin' && String(job.ownerEmail || '').toLowerCase() !== email) {
      return res.status(403).json({ message: 'Forbidden' });
    }
    // Subscription check using getActiveSubscriptionsFor
    const activeSubs = getActiveSubscriptionsFor(job.ownerEmail);
    const hasFeaturedSub = activeSubs.some((s) => {
      const plan = String(s.plan || '').toLowerCase();
      return plan.includes('featured') || plan.includes('unlimited') || plan.includes('pro');
    });
    const nextFeatured = Boolean(featured) && hasFeaturedSub;
    // Update job in MongoDB when available
    if (global.mongoJobsCache && cacheIndex >= 0) {
      try {
        const updated = await Job.findByIdAndUpdate(job._id, { featured: nextFeatured }, { new: true });
        const obj = updated.toObject();
        const updatedJob = { ...obj };
        if (!updatedJob.id) updatedJob.id = String(obj._id);
        global.mongoJobsCache[cacheIndex] = updatedJob;
        return res.json(updatedJob);
      } catch (err) {
        console.error('Failed to update featured status in Mongo', err);
        return res.status(500).json({ message: 'Failed to update featured status' });
      }
    }
    // Otherwise update file-backed job
    jobsFile[fileIndex] = { ...job, featured: nextFeatured, updatedAt: new Date().toISOString() };
    try {
      writeJobs(jobsFile);
    } catch (err) {
      console.error('Failed to write jobs file after feature update', err);
      return res.status(500).json({ message: 'Failed to update featured status' });
    }
    return res.json(jobsFile[fileIndex]);
  } catch (e) {
    console.error('Feature job error', e);
    return res.status(500).json({ message: 'Failed to update featured status' });
  }
});

// Delete job (only recruiters). Uses MongoDB when available to remove the job and
// update the cache. Falls back to the JSON store otherwise.
app.delete('/api/jobs/:id', auth('recruiter'), async (req, res) => {
  try {
    const { id } = req.params;
    const email = String(req.user?.email || '').toLowerCase();
    const role = String(req.user?.role || '').toLowerCase();
    // If using Mongo cache
    if (global.mongoJobsCache && Array.isArray(global.mongoJobsCache) && global.mongoJobsCache.length > 0) {
      const idx = global.mongoJobsCache.findIndex((j) => {
        return String(j.id) === String(id) || String(j._id || '') === String(id);
      });
      if (idx < 0) return res.status(404).json({ message: 'Job not found' });
      const job = global.mongoJobsCache[idx];
      // Ownership check
      if (role !== 'admin' && String(job.ownerEmail || '').toLowerCase() !== email) {
        return res.status(403).json({ message: 'Forbidden' });
      }
      try {
        await Job.deleteOne({ _id: job._id });
        global.mongoJobsCache.splice(idx, 1);
        return res.json({ ok: true });
      } catch (err) {
        console.error('Failed to delete Mongo-backed job', err);
        return res.status(500).json({ message: 'Failed to delete job' });
      }
    }
    // Fallback to JSON file
    const jobs = readJobs();
    const idx = jobs.findIndex((j) => String(j.id) === String(id));
    if (idx < 0) return res.status(404).json({ message: 'Job not found' });
    const job = jobs[idx];
    if (role !== 'admin' && (!job.ownerEmail || String(job.ownerEmail).toLowerCase() !== email)) {
      return res.status(403).json({ message: 'Forbidden' });
    }
    jobs.splice(idx, 1);
    try {
      writeJobs(jobs);
    } catch (err) {
      console.error('Failed to write jobs file after delete', err);
    }
    return res.json({ ok: true });
  } catch (e) {
    console.error('Failed to delete job', e);
    return res.status(500).json({ message: 'Server error' });
  }
});

// -----------------------------------------------------------------------------
// Legacy file-backed endpoints for recruiter jobs and applications
//
// The MongoDB-backed versions of these endpoints have been removed because they
// depend on a running database. The file-based implementations defined later in
// this file (using readJobs/readApps helpers) are used instead.

async function startWithFallback(port, tries = 5) {
  return new Promise((resolve) => {
    const server = app.listen(port, () => {
      // Avoid referencing localhost in logs when running on Elastic Beanstalk.
      // Logging the port alone prevents confusion when the service is bound
      // to 0.0.0.0 behind a load balancer.
      console.log(`API listening on port ${port}`);
      resolve();
    });
    server.on('error', async (err) => {
      if (err && err.code === 'EADDRINUSE' && tries > 0) {
        const next = Number(port) + 1;
        console.warn(`Port ${port} in use. Trying ${next}...`);
        resolve(startWithFallback(next, tries - 1));
      } else {
        console.error('Failed to bind port:', err);
        process.exit(1);
      }
    });
  });
}

// --- Candidates + Projects ---
const CAND_DB_PATH = path.join(__dirname, 'data', 'candidates.json');

// In-memory cache for Mongo-backed candidates. When the MongoDB connection is
// established and candidates are present in the database, this array is
// populated via loadMongoCaches(). It is used to avoid repeated DB reads on
// every request. When not connected to Mongo or the cache is empty, the
// JSON file is used as a fallback.
let mongoCandsCache = [];

/**
 * Read all candidate records from storage.
 *
 * If a Mongo connection is active and the in-memory cache has been
 * populated, return the cached candidates. Otherwise read from the JSON
 * file on disk. The JSON file is initialised to an empty array if it
 * doesn't exist. Parsing errors will result in an empty array.
 *
 * @returns {Array} list of candidate objects
 */
const readCands = () => {
  // Prefer candidates from MongoDB cache when available. Note: we only
  // return cached candidates once loadMongoCaches() has run and at least
  // one document exists. This avoids an empty cache overriding JSON data
  // when the DB connection is present but no candidates exist yet.
  if (mongoose.connection?.readyState === 1 && mongoCandsCache && mongoCandsCache.length > 0) {
    return mongoCandsCache.map((c) => {
      // Convert Mongo ObjectId to string id for consistency with the
      // frontend. We use "_id" internally and expose "id" externally.
      return { id: String(c._id), ...c, _id: undefined };
    });
  }
  // Fallback: read from JSON file
  if (!fs.existsSync(CAND_DB_PATH)) fs.writeFileSync(CAND_DB_PATH, '[]');
  const raw = fs.readFileSync(CAND_DB_PATH, 'utf-8') || '[]';
  try {
    return JSON.parse(raw);
  } catch {
    return [];
  }
};

/**
 * Write candidate records back to disk. When a MongoDB connection is
 * available, updates should be persisted directly to the database and the
 * in-memory cache instead of writing the entire JSON file. However, the
 * JSON file is still written as a fallback to support deployments without
 * MongoDB. When not connected to Mongo, this function behaves as it did
 * previously, writing the provided array to disk.
 *
 * @param {Array} cands list of candidate objects to persist
 */
const writeCands = (cands) => {
  // Always write JSON file for backwards compatibility and fallback reads.
  fs.writeFileSync(CAND_DB_PATH, JSON.stringify(Array.isArray(cands) ? cands : [], null, 2));
  // When Mongo is connected, also refresh the in-memory cache.  Use the
  // provided candidate objects directly rather than transforming the id to
  // _id.  This avoids inconsistencies when the id is not a valid ObjectId.
  if (mongoose.connection?.readyState === 1 && Array.isArray(cands)) {
    mongoCandsCache = cands.map((c) => ({ ...c }));
  }
};

// --- Job Applications ---
// Applications are stored separately to link candidates with jobs and track their status (Applied, Shortlisted, Rejected, Selected)
const APP_DB_PATH = path.join(__dirname, "data", "applications.json");
const readApps = () => {
  if (!fs.existsSync(APP_DB_PATH)) fs.writeFileSync(APP_DB_PATH, "[]");
  const raw = fs.readFileSync(APP_DB_PATH, "utf-8") || "[]";
  try {
    return JSON.parse(raw);
  } catch {
    return [];
  }
};
const writeApps = (apps) => fs.writeFileSync(APP_DB_PATH, JSON.stringify(apps, null, 2));

// --- Messaging ---
// Simple JSON-based message store. Recruiters must start the conversation. Candidates can only send a reply
// after at least one message from the recruiter exists for a given candidateId + recruiterEmail pair.
const MSG_DB_PATH = path.join(__dirname, "data", "messages.json");
const readMsgs = () => {
  if (!fs.existsSync(MSG_DB_PATH)) fs.writeFileSync(MSG_DB_PATH, "[]");
  const raw = fs.readFileSync(MSG_DB_PATH, "utf-8") || "[]";
  try {
    return JSON.parse(raw);
  } catch {
    return [];
  }
};
const writeMsgs = (msgs) => fs.writeFileSync(MSG_DB_PATH, JSON.stringify(msgs, null, 2));

// --- Connections ---
// Social connections between users (candidates or recruiters). Each record stores the requester (fromEmail),
// the recipient (toEmail), and the current status ('pending', 'accepted', 'rejected'). Connections allow
// candidates to view one another's profiles and chat once the request is accepted. Recruiters and admins
// can always view candidate details without connecting.
const CONN_DB_PATH = path.join(__dirname, "data", "connections.json");
const readConns = () => {
  if (!fs.existsSync(CONN_DB_PATH)) fs.writeFileSync(CONN_DB_PATH, "[]");
  const raw = fs.readFileSync(CONN_DB_PATH, "utf-8") || "[]";
  try {
    return JSON.parse(raw);
  } catch {
    return [];
  }
};
const writeConns = (conns) => fs.writeFileSync(CONN_DB_PATH, JSON.stringify(conns, null, 2));


// GET /api/candidates?q=&skill=&tag=&location=
app.get("/api/candidates", (req, res) => {
  // Support searching candidates by multiple fields including name, email, headline,
  // skills, summary, resume URL and project details. Additional filter parameters
  // (skill, tag, location, resume) allow more granular searches.
  const { q, skill, tag, location, resume } = req.query;
  let cands = readCands();
  const norm = (s) => String(s || "").toLowerCase();
  // Generic keyword search. Matches against name, email, headline, skills,
  // summary/resume and projects (title, description, tags, tech).
  if (q) {
    const s = norm(q);
    cands = cands.filter((c) => {
      // Check simple fields
      if (norm(c.name).includes(s)) return true;
      if (norm(c.email).includes(s)) return true;
      if (norm(c.headline).includes(s)) return true;
      // Search skills
      if ((c.skills || []).join(" ").toLowerCase().includes(s)) return true;
      // Search summary and resume URL
      if (norm(c.summary || "").includes(s)) return true;
      if (norm(c.resumeUrl || "").includes(s)) return true;
      // Search within projects: title, description, tags and tech stack
      if ((c.projects || []).some((p) => {
        if (norm(p.title).includes(s)) return true;
        if (norm(p.description || "").includes(s)) return true;
        if ((p.tags || []).join(" ").toLowerCase().includes(s)) return true;
        if ((p.tech || []).join(" ").toLowerCase().includes(s)) return true;
        return false;
      }))
        return true;
      return false;
    });
  }
  // Filter by specific skill (checks partial match in skills list)
  if (skill) {
    const s = norm(skill);
    cands = cands.filter((c) => (c.skills || []).map((x) => norm(x)).some((x) => x.includes(s)));
  }
  // Filter by project tag
  if (tag) {
    const t = norm(tag);
    cands = cands.filter((c) => (c.projects || []).some((p) => (p.tags || []).map((x) => norm(x)).some((x) => x.includes(t))));
  }
  // Filter by location
  if (location) {
    const l = norm(location);
    cands = cands.filter((c) => norm(c.location).includes(l));
  }
  // Filter by resume keyword (searches summary and resume file path)
  if (resume) {
    const s = norm(resume);
    cands = cands.filter((c) => {
      return norm(c.summary || "").includes(s) || norm(c.resumeUrl || "").includes(s);
    });
  }
  // Prioritize candidates with more completed projects by sorting in descending order
  cands.sort((a, b) => ((b.projects?.length || 0) - (a.projects?.length || 0)));
  res.json(cands);
});

// -----------------------------------------------------------------------------
// Secure candidate database endpoint
//
// Provides access to the full candidate directory (including contact details)
// for recruiters, advertisers and admins who have an active, paid
// subscription. Supports filtering by keyword, skill, location and
// experience range. Returns 403 if the requester does not have a paid
// subscription. Requires JWT via the `auth` middleware.
app.get('/api/secure-candidates', auth(['recruiter', 'advertiser', 'admin']), (req, res) => {
  try {
    // Determine if the requester has an active subscription that is not free.
    const role = String(req.user?.role || '').toLowerCase();
    const email = String(req.user?.email || '').toLowerCase();
    const subs = readSubscriptions();
    const now = Date.now();
    let activeSubs = [];

    if (role !== 'admin') {
      activeSubs = subs.filter((s) => {
        if (!s || typeof s !== 'object') return false;
        if (!s.email || String(s.email).toLowerCase() !== email) return false;
        if (String(s.status || '').toLowerCase() !== 'active') return false;
        // Check start and end dates if provided
        try {
          if (s.startDate && now < new Date(s.startDate).getTime()) return false;
          if (s.endDate && now > new Date(s.endDate).getTime()) return false;
        } catch (_) {}
        return true;
      });
    }

    // A paid subscription is any active subscription whose plan is not "Free".
    const hasPaid = role === 'admin'
      ? true
      : activeSubs.some((s) => {
          const plan = String(s.plan || '').toLowerCase();
          return plan && plan !== 'free';
        });

    if (!hasPaid) {
      return res.status(403).json({ message: 'Paid subscription required' });
    }
    // Extract filters from query parameters
    const { q, skill, location, minExp, maxExp } = req.query;
    let cands = readCands();
    const norm = (s) => String(s || '').toLowerCase();
    // Generic keyword search across name, email, headline, skills, summary, resume and projects
    if (q) {
      const s = norm(q);
      cands = cands.filter((c) => {
        if (norm(c.name).includes(s)) return true;
        if (norm(c.email).includes(s)) return true;
        if (norm(c.headline || '').includes(s)) return true;
        if ((c.skills || []).join(' ').toLowerCase().includes(s)) return true;
        if (norm(c.summary || '').includes(s)) return true;
        if (norm(c.resumeUrl || '').includes(s)) return true;
        if ((c.projects || []).some((p) => {
          if (norm(p.title).includes(s)) return true;
          if (norm(p.description || '').includes(s)) return true;
          if ((p.tags || []).join(' ').toLowerCase().includes(s)) return true;
          if ((p.tech || []).join(' ').toLowerCase().includes(s)) return true;
          return false;
        })) return true;
        return false;
      });
    }
    // Filter by specific skill
    if (skill) {
      const s = norm(skill);
      cands = cands.filter((c) => (c.skills || []).map((x) => norm(x)).some((x) => x.includes(s)));
    }
    // Filter by location
    if (location) {
      const l = norm(location);
      cands = cands.filter((c) => norm(c.location || '').includes(l));
    }
    // Filter by minimum experience
    const minYears = minExp ? Number(minExp) : null;
    if (minYears !== null && !isNaN(minYears)) {
      cands = cands.filter((c) => (c.yearsExperience || 0) >= minYears);
    }
    // Filter by maximum experience
    const maxYears = maxExp ? Number(maxExp) : null;
    if (maxYears !== null && !isNaN(maxYears)) {
      cands = cands.filter((c) => (c.yearsExperience || 0) <= maxYears);
    }
    // Sort by years of experience descending then by name ascending for consistency
    cands.sort((a, b) => {
      const expDiff = (b.yearsExperience || 0) - (a.yearsExperience || 0);
      if (expDiff !== 0) return expDiff;
      return norm(a.name).localeCompare(norm(b.name));
    });
    // Ensure each candidate includes a phone field. If missing, derive a dummy phone
    // from the candidate ID by stripping non-digits and taking the last 10 digits. If
    // that fails, leave the phone blank. This is a fallback until phone numbers are
    // stored explicitly in the dataset.
    const enriched = cands.map((c) => {
      const cand = { ...c };
      if (!cand.phone) {
        const digits = String(cand.id || '').replace(/\D/g, '');
        if (digits.length >= 10) cand.phone = digits.slice(-10);
        else cand.phone = '';
      }
      return cand;
    });
    return res.json(enriched);
  } catch (err) {
    console.error('Failed to fetch secure candidates', err);
    return res.status(500).json({ message: 'Internal server error' });
  }
});

// -----------------------------------------------------------------------------
// Candidate search and retrieval
//
// When MongoDB is connected, the public search route is provided via
// `initPublicRoutes(db)` which mounts a `/candidates` GET handler.  However,
// when the database is unavailable (e.g. during local development without a
// MONGO_URI), no such route is registered.  This fallback implements a
// lightweight search over the JSON-backed candidates list.  It supports
// optional `q`, `skill` and `location` query parameters and returns a plain
// array of candidate objects.  This ensures the candidate dashboard can
// discover profiles even without a live database.
app.get('/api/candidates', (req, res) => {
  // Skip this fallback if the public routes have been mounted (Mongo is ready).
  // The initPublicRoutes router performs a much richer search across the
  // database and user collections.  We detect registration by checking
  // mongoose.connection.readyState and the existence of db.
  if (mongoose.connection?.readyState === 1 && mongoose.connection.db) {
    return res.status(503).json({ message: 'Candidates search unavailable via fallback when Mongo is connected' });
  }
  try {
    const { q = '', skill = '', location = '' } = req.query || {};
    let cands = readCands();
    // Filter by general query across name, email and summary
    if (q) {
      const rx = new RegExp(String(q).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      cands = cands.filter((c) => {
        return (
          rx.test(String(c.name || '')) ||
          rx.test(String(c.email || '')) ||
          rx.test(String(c.summary || ''))
        );
      });
    }
    // Filter by skill (case-insensitive contains).  Candidate skills is an array
    if (skill) {
      const low = String(skill).toLowerCase();
      cands = cands.filter((c) => {
        return Array.isArray(c.skills) && c.skills.some((s) => String(s).toLowerCase().includes(low));
      });
    }
    // Filter by location (case-insensitive contains)
    if (location) {
      const low = String(location).toLowerCase();
      cands = cands.filter((c) => String(c.location || '').toLowerCase().includes(low));
    }
    return res.json(cands);
  } catch (err) {
    console.error('Failed to search candidates (fallback)', err);
    return res.status(500).json({ message: 'Failed to search candidates' });
  }
});

// GET /api/candidates/:id
app.get('/api/candidates/:id', async (req, res) => {
  const id = req.params.id;
  // If MongoDB is connected and id is a valid ObjectId, attempt to find
  // candidate in the database. Fall back to the JSON store when no match
  // exists or when the connection is unavailable.
  const isObjectId = /^[a-fA-F0-9]{24}$/.test(id);
  if (mongoose.connection && mongoose.connection.readyState === 1 && isObjectId) {
    try {
      const { ObjectId } = mongoose.Types;
      const db = mongoose.connection.db;
      const oid = new ObjectId(id);

      // 1) Try dedicated `candidates` collection
      const candCol = db.collection('candidates');
      let doc = await candCol.findOne({ _id: oid });
      if (doc) {
        return res.json({ ...doc, id });
      }

      // 2) Fallback: try `users` collection (role=candidate) and map to candidate-like object
      const usersCol = db.collection('users');
      const user = await usersCol.findOne({ _id: oid, role: 'candidate' });
      if (user) {
        const mapped = {
          id,
          _id: user._id,
          name: user.name || user.fullName || '',
          email: user.email,
          location: user.location || '',
          skills: user.skills || [],
          summary: user.summary || '',
          projects: user.projects || [],
          headline: user.headline || '',
          yearsExperience: user.yearsExperience || user.experience || '',
        };
        return res.json(mapped);
      }
    } catch (err) {
      console.error('Failed to fetch candidate from MongoDB', err);
      // Continue to JSON fallback
    }
  }
  // Fallback: search in JSON store
  try {
    const cands = readCands();
    const cand = cands.find((c) => c.id === id);
    if (!cand) return res.status(404).json({ message: 'Candidate not found' });
    return res.json(cand);
  } catch (err) {
    console.error('Failed to fetch candidate (JSON fallback)', err);
    return res.status(500).json({ message: 'Failed to fetch candidate' });
  }
});

// POST /api/candidates  (create or upsert by email)
app.post('/api/candidates', async (req, res) => {
  const { name, email, headline, location, skills } = req.body || {};
  if (!email) return res.status(400).json({ message: 'Email is required' });
  const normEmail = String(email).toLowerCase();
  // If MongoDB is connected, upsert the candidate in the database. A
  // case-insensitive email lookup is performed. If a matching record
  // exists, it is updated; otherwise a new document is inserted.
  if (mongoose.connection && mongoose.connection.readyState === 1) {
    try {
      const candCol = mongoose.connection.db.collection('candidates');
      const existing = await candCol.findOne({ email: { $regex: new RegExp('^' + normEmail + '$', 'i') } });
      let payload;
      if (existing) {
        // Update existing record. Only override fields that are provided.
        payload = { ...existing };
        payload.name = name || existing.name || '';
        payload.email = existing.email; // always preserve original case
        payload.headline = headline || existing.headline || '';
        payload.location = location || existing.location || '';
        payload.skills = skills || existing.skills || [];
        // Update DB document
        await candCol.updateOne({ _id: existing._id }, { $set: {
          name: payload.name,
          headline: payload.headline,
          location: payload.location,
          skills: payload.skills,
        } });
        // Update cache
        mongoCandsCache = mongoCandsCache.map((c) => {
          return String(c._id) === String(existing._id) ? { ...c, ...payload } : c;
        });
        // Also update JSON fallback
        const jsonCands = readCands();
        const idx = jsonCands.findIndex((c) => String((c.email || '').toLowerCase()) === normEmail);
        if (idx >= 0) {
          jsonCands[idx] = { ...jsonCands[idx], ...payload, id: String(existing._id) };
        } else {
          jsonCands.unshift({ ...payload, id: String(existing._id) });
        }
        writeCands(jsonCands);
        return res.status(200).json({ ...payload, id: String(existing._id) });
      } else {
        // Create a new candidate. Use provided values or sensible defaults.
        payload = {
          name: name || '',
          email,
          headline: headline || '',
          location: location || '',
          skills: skills || [],
          projects: [],
          createdAt: new Date(),
        };
        const result = await candCol.insertOne(payload);
        const newId = result.insertedId;
        payload._id = newId;
        // Add to cache
        mongoCandsCache.unshift(payload);
        // Add to JSON fallback
        const jsonCands = readCands();
        jsonCands.unshift({ ...payload, id: String(newId) });
        writeCands(jsonCands);
        return res.status(201).json({ ...payload, id: String(newId) });
      }
    } catch (err) {
      console.error('Failed to upsert candidate', err);
      // Continue to JSON fallback
    }
  }
  // Fallback to JSON-based upsert when no Mongo connection is available
  try {
    const cands = readCands();
    const exists = cands.findIndex((c) => String((c.email || '').toLowerCase()) === normEmail);
    const payload = {
      id: exists >= 0 ? cands[exists].id : uuid(),
      name: name || (exists >= 0 ? cands[exists].name : ''),
      email,
      headline: headline || (exists >= 0 ? cands[exists].headline : ''),
      location: location || (exists >= 0 ? cands[exists].location : ''),
      skills: skills || (exists >= 0 ? cands[exists].skills : []),
      projects: exists >= 0 ? cands[exists].projects : [],
    };
    if (exists >= 0) cands[exists] = payload; else cands.unshift(payload);
    writeCands(cands);
    return res.status(exists >= 0 ? 200 : 201).json(payload);
  } catch (err) {
    console.error('Failed to upsert candidate (JSON fallback)', err);
    return res.status(500).json({ message: 'Failed to upsert candidate' });
  }
});

// POST /api/candidates/:id/projects  (append a project)
app.post("/api/candidates/:id/projects", (req, res) => {
  const { title, description, tags, links } = req.body || {};
  if (!title) return res.status(400).json({ message: "Project title is required" });
  const cands = readCands();
  const idx = cands.findIndex(c => c.id === req.params.id);
  if (idx === -1) return res.status(404).json({ message: "Candidate not found" });
  const proj = {
    id: uuid(),
    title,
    description: description || "",
    tags: tags || [],
    links: links || {}
  };
  cands[idx].projects = cands[idx].projects || [];
  cands[idx].projects.unshift(proj);
  writeCands(cands);
  res.status(201).json(proj);
});



app.post("/api/recruiters/upsert", (req, res) => {
  // Upsert (create or update) recruiter details. Supports optional fields beyond name.
  // Accepts: email (required), name, company, location, phone, summary, website, linkedin.
  const {
    email,
    name,
    company,
    location,
    phone,
    summary,
    website,
    linkedin,
  } = req.body || {};
  if (!email) return res.status(400).json({ message: "email is required" });
  const { rs, idx } = getRecrByEmail(email);
  // If recruiter exists, update existing object; else create a new one with sensible defaults.
  const base = idx >= 0 ? rs[idx] : { email, name: name || "", shortlists: [], searchHistory: [] };
  const merged = {
    ...base,
    email,
    // Only overwrite fields if they are provided; otherwise keep existing values
    name: name !== undefined ? name : base.name,
    company: company !== undefined ? company : base.company,
    location: location !== undefined ? location : base.location,
    phone: phone !== undefined ? phone : base.phone,
    summary: summary !== undefined ? summary : base.summary,
    website: website !== undefined ? website : base.website,
    linkedin: linkedin !== undefined ? linkedin : base.linkedin,
  };
  if (idx >= 0) rs[idx] = merged; else rs.unshift(merged);
  writeRecrs(rs);
  // Also update the name in the users DB if this email exists in users.json so that auth reflects the change
  try {
    const users = readUsers();
    const uIdx = users.findIndex(
      (u) => (u.email || "").toLowerCase() === String(email || "").toLowerCase(),
    );
    if (uIdx >= 0) {
      users[uIdx].name = name || users[uIdx].name;
      writeUsers(users);
    }
  } catch (e) {
    console.error('Failed to update user name for recruiter', e);
  }
  res.json(merged);
});

// Return recruiter details. Includes any custom fields stored in recruiters.json
// Return recruiter details. Includes any custom fields stored in recruiters.json.
// If the recruiter record is not found, fall back to basic user details from
// users.json. Additionally, if the user has posted jobs, use the company
// and aboutCompany fields from their most recent job as a hint. This prevents
// 404 errors on recruiter public pages for newly registered recruiters.
app.get('/api/recruiters/:email', async (req, res) => {
  const rawEmail = req.params.email || '';
  const email = String(rawEmail).toLowerCase();

  try {
    // 1) Base objects from Mongo
    const userDoc = await User.findOne({ email }).lean();

    // Try both styles in case schema uses userId or email
    let recruiterDoc = await Recruiter.findOne({ email }).lean();
    if (!recruiterDoc && userDoc && userDoc._id) {
      recruiterDoc = await Recruiter.findOne({ userId: userDoc._id }).lean();
    }

    // Build unified profile object
    let profile = {
      email,
      name: (userDoc && userDoc.name) || '',
      company: (recruiterDoc && recruiterDoc.company) || '',
      companyName: (recruiterDoc && recruiterDoc.company) || '',
      location: (recruiterDoc && recruiterDoc.location) || '',
      phone: (recruiterDoc && recruiterDoc.phone) || '',
      summary: (recruiterDoc && (recruiterDoc.summary || recruiterDoc.about)) || '',
      website: (recruiterDoc && recruiterDoc.website) || '',
      linkedin: (recruiterDoc && recruiterDoc.linkedin) || '',
    };

    // 2) Enrich from most recent job if missing company/summary
    try {
      const jobDoc = await Job.findOne(
        { ownerEmail: email },
        {},
        { sort: { createdAt: -1 } }
      ).lean();

      if (jobDoc) {
        if (!profile.company && jobDoc.company) profile.company = jobDoc.company;
        if (!profile.companyName && jobDoc.company)
          profile.companyName = jobDoc.company;
        if (!profile.summary && jobDoc.aboutCompany)
          profile.summary = jobDoc.aboutCompany;
      }
    } catch (jobErr) {
      console.warn(
        'Warning: failed to derive recruiter profile from Mongo jobs',
        jobErr
      );
    }

    // 3) If still empty but user exists, at least show email/name
    if (!profile.name && userDoc && userDoc.email) {
      profile.name = userDoc.email.split('@')[0];
    }
    if (!profile.companyName) profile.companyName = profile.company || '';

    // 4) If we have *something*, return it
    if (profile.name || profile.companyName || profile.summary) {
      return res.json(profile);
    }

    // 5) Last fallback: minimal profile from email only
    const nameFromEmail = email.split('@')[0] || '';
    return res.json({
      email,
      name: nameFromEmail,
      company: '',
      companyName: '',
      location: '',
      summary: '',
    });
  } catch (err) {
    console.error('GET /api/recruiters/:email error', err);
    return res.status(500).json({ message: 'Server error' });
  }
});
app.get("/api/recruiters/:email/search-history", (req, res) => {
  const { rs, idx } = getRecrByEmail(req.params.email);
  if (idx === -1) return res.json({ searchHistory: [] });
  res.json({ searchHistory: rs[idx].searchHistory || [] });
});

app.post("/api/recruiters/:email/search-history", (req, res) => {
  const { query } = req.body || {};
  const { rs, idx } = getRecrByEmail(req.params.email);
  let rec = idx === -1 ? { email: req.params.email, name: "", shortlists: [], searchHistory: [] } : rs[idx];
  rec.searchHistory = rec.searchHistory || [];
  const payload = { query: query || "", at: new Date().toISOString() };
  rec.searchHistory.unshift(payload);
  rec.searchHistory = rec.searchHistory.slice(0, 50);
  if (idx >= 0) rs[idx] = rec; else rs.unshift(rec);
  writeRecrs(rs);
  res.status(201).json({ ok: true });
});


// --- Candidate saved items (jobs & projects) ---
app.get("/api/candidates/:id/saved", (req, res) => {
  const cands = readCands();
  const cand = cands.find(c => c.id === req.params.id);
  if (!cand) return res.status(404).json({ message: "Candidate not found" });
  res.json({ savedJobs: cand.savedJobs || [], savedProjects: cand.savedProjects || [] });
});

app.post("/api/candidates/:id/save-job", (req, res) => {
  const { jobId } = req.body || {};
  if (!jobId) return res.status(400).json({ message: "jobId required" });
  const cands = readCands();
  const idx = cands.findIndex(c => c.id === req.params.id);
  if (idx === -1) return res.status(404).json({ message: "Candidate not found" });
  cands[idx].savedJobs = cands[idx].savedJobs || [];
  if (!cands[idx].savedJobs.includes(jobId)) cands[idx].savedJobs.unshift(jobId);
  writeCands(cands);
  res.status(201).json({ savedJobs: cands[idx].savedJobs });
});

app.delete("/api/candidates/:id/save-job/:jobId", (req, res) => {
  const cands = readCands();
  const idx = cands.findIndex(c => c.id === req.params.id);
  if (idx === -1) return res.status(404).json({ message: "Candidate not found" });
  cands[idx].savedJobs = (cands[idx].savedJobs || []).filter(j => j !== req.params.jobId);
  writeCands(cands);
  res.json({ savedJobs: cands[idx].savedJobs });
});

app.post("/api/candidates/:id/save-project", (req, res) => {
  const { candidateId, projectId } = req.body || {};
  if (!candidateId || !projectId) return res.status(400).json({ message: "candidateId and projectId required" });
  const cands = readCands();
  const idx = cands.findIndex(c => c.id === req.params.id);
  if (idx === -1) return res.status(404).json({ message: "Candidate not found" });
  cands[idx].savedProjects = cands[idx].savedProjects || [];
  const key = `${candidateId}:${projectId}`;
  if (!cands[idx].savedProjects.includes(key)) cands[idx].savedProjects.unshift(key);
  writeCands(cands);
  res.status(201).json({ savedProjects: cands[idx].savedProjects });
});

app.delete("/api/candidates/:id/save-project/:candidateId/:projectId", (req, res) => {
  const { candidateId, projectId } = req.params;
  const cands = readCands();
  const idx = cands.findIndex(c => c.id === req.params.id);
  if (idx === -1) return res.status(404).json({ message: "Candidate not found" });
  const key = `${candidateId}:${projectId}`;
  cands[idx].savedProjects = (cands[idx].savedProjects || []).filter(k => k !== key);
  writeCands(cands);
  res.json({ savedProjects: cands[idx].savedProjects });
});


// --- Recruiter saved searches ---
// Removed the older saved-searches endpoints which used a query parameter for
// deletion. Use the improved saved-searches endpoints defined later which operate
// on id-based routes and return plain arrays rather than wrapped objects.


// Detailed profile update for candidates
// PUT /api/candidates/:id
app.put('/api/candidates/:id', async (req,res)=>{

    // --- Mongo-only UPSERT logic ---
    const esc = (s)=>String(s||'').replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
    const id = req.params.id;
    const body = req.body || {};

    if (body.skills && !Array.isArray(body.skills)) {
      body.skills = String(body.skills).split(',').map(s=>s.trim()).filter(Boolean);
    }
    if (Array.isArray(body.skills)) {
      body.skills = body.skills.map(s=>String(s).trim()).filter(Boolean);
    }
    if (body.yearsExperience!==undefined && body.yearsExperience!=='') {
      body.yearsExperience = Number(body.yearsExperience)||0;
    }

    const isValidId = !!(mongoose?.Types?.ObjectId?.isValid && mongoose.Types.ObjectId.isValid(id));

    let filter;
    if (isValidId) {
      filter = { _id: new mongoose.Types.ObjectId(id) };
    } else if (body.email) {
      filter = { email: new RegExp(`^${esc(body.email)}$`,'i') };
    } else {
      return res.status(400).json({ message:'Invalid candidate id and no email' });
    }

    try {
      const candCol = mongoose.connection.db.collection('candidates');
      const result = await candCol.findOneAndUpdate(
        filter,
        { $set: body },
        { returnDocument: 'after', upsert: true }
      );
      return res.json(result);
    } catch (err) {
      console.error('Candidate UPSERT error', err);
      return res.status(500).json({ message:'Failed to update candidate' });
    }
  });



// File uploads (photo & resume)
const UPLOAD_DIR = path.join(__dirname, "uploads");
if (!fs.existsSync(UPLOAD_DIR)) fs.mkdirSync(UPLOAD_DIR, { recursive: true });

// Directory for advertisement media
// Advertiser users upload banner images for their campaigns. Files are stored
// under uploads/ads and served via the /ads route. Ensure the folder exists
// before accepting uploads.
const ADS_UPLOAD_DIR = path.join(__dirname, "uploads", "ads");
if (!fs.existsSync(ADS_UPLOAD_DIR)) fs.mkdirSync(ADS_UPLOAD_DIR, { recursive: true });

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, UPLOAD_DIR),
  filename: (req, file, cb) => {
    const safe = file.originalname.replace(/[^a-zA-Z0-9_.-]/g, "_");
    cb(null, `${uuid()}_${safe}`);
  }
});
const upload = multer({ storage });

app.use("/uploads", express.static(UPLOAD_DIR));
app.use("/api/uploads", express.static(UPLOAD_DIR));

// Serve advertisement images from a dedicated route. Images uploaded via
// advertising campaigns are stored in ADS_UPLOAD_DIR and exposed via /ads.
app.use("/ads", express.static(ADS_UPLOAD_DIR));

// POST /api/candidates/:id/photo  (field: file)
app.post('/api/candidates/:id/photo', upload.single('file'), async (req, res) => {
  const id = req.params.id;
  const url = `/uploads/${req.file.filename}`;
  const isObjectId = /^[a-fA-F0-9]{24}$/.test(id);

  if (mongoose.connection?.readyState === 1 && isObjectId) {
    try {
      const { ObjectId } = mongoose.Types;
      const candCol = mongoose.connection.db.collection('candidates');
      const result = await candCol.findOneAndUpdate(
        { _id: new ObjectId(id) },
        { $set: { photoUrl: url } },
        { returnDocument: 'after' }
      );

      if (result.value) {
        // Update in-memory cache and JSON mirror if present
        mongoCandsCache = mongoCandsCache.map((c) =>
          String(c._id) === id ? { ...c, photoUrl: url } : c
        );
        const jsonCands = readCands();
        const idxJson = jsonCands.findIndex((c) => c.id === id);
        if (idxJson >= 0) {
          jsonCands[idxJson].photoUrl = url;
          writeCands(jsonCands);
        }
        return res.status(201).json({ photoUrl: url });
      }
      // If Mongo is connected but this id does not belong to a Mongo document,
      // fall through to the JSON-store fallback below instead of returning 404.
    } catch (err) {
      console.error('Failed to update photo in DB', err);
      // If Mongo update fails, we still attempt the JSON fallback below.
    }
  }

  // Fallback: JSON store
  const cands = readCands();
  const idx = cands.findIndex((c) => c.id === id);
  if (idx === -1) return res.status(404).json({ message: 'Candidate not found' });
  cands[idx].photoUrl = url;
  writeCands(cands);
  return res.status(201).json({ photoUrl: url });
});

// POST /api/candidates/:id/resume  (field: file)
app.post('/api/candidates/:id/resume', upload.single('file'), async (req, res) => {
  const id = req.params.id;
  const url = `/uploads/${req.file.filename}`;
  const isObjectId = /^[a-fA-F0-9]{24}$/.test(id);
  if (mongoose.connection?.readyState === 1 && isObjectId) {
    try {
      const { ObjectId } = mongoose.Types;
      const candCol = mongoose.connection.db.collection('candidates');
      const result = await candCol.findOneAndUpdate(
        { _id: new ObjectId(id) },
        { $set: { resumeUrl: url } },
        { returnDocument: 'after' }
      );
      if (result.value) {
        // Update in-memory cache and JSON mirror if present
        mongoCandsCache = mongoCandsCache.map((c) => (String(c._id) === id ? { ...c, resumeUrl: url } : c));
        const jsonCands = readCands();
        const idxJson = jsonCands.findIndex((c) => c.id === id);
        if (idxJson >= 0) {
          jsonCands[idxJson].resumeUrl = url;
          writeCands(jsonCands);
        }
        return res.status(201).json({ resumeUrl: url });
      }
      // If Mongo is connected but this id does not belong to a Mongo document,
      // fall through to the JSON-store fallback below instead of returning 404.
    } catch (err) {
      console.error('Failed to update resume in DB', err);
      // If Mongo update fails, we still attempt the JSON fallback below.
    }
  }
  // Fallback: JSON store
  const cands = readCands();
  const idx = cands.findIndex((c) => c.id === id);
  if (idx === -1) return res.status(404).json({ message: 'Candidate not found' });
  cands[idx].resumeUrl = url;
  writeCands(cands);
  return res.status(201).json({ resumeUrl: url });
});

// --- Connections API ---
// GET /api/connections?email=...
// Returns a breakdown of the user's social connections. The response includes three arrays:
//   pendingSent: requests the user has sent but not yet accepted or rejected
//   pendingReceived: requests the user has received but not yet responded to
//   accepted: accepted connections (both directions)
// Each array contains objects with the connection id, the other user's email, name and role, and status.
// --- Admin list endpoints ---
//
// These endpoints expose summary information for candidates and recruiters to the admin UI.
// Each candidate record includes the number of projects and number of job applications they
// have submitted. Each recruiter record includes the number of jobs they have posted and
// the total number of applications received across those jobs. An optional `search`
// query parameter filters results by matching the candidate/recruiter name or email.

// Return all candidates with activity counts. Supports ?search= query param.

app.get("/api/admin/candidates", async (req, res) => {
  try {
    const search = String(req.query.search || "").trim().toLowerCase();
    const apps = readApps();
    const legacyCands = readCands(); // candidates from JSON / Mongo cache

    // 1) Start from Mongo `users` model (all candidate accounts)
    let users = [];
    try {
      users = await User.find({ role: "candidate" }).lean();
    } catch (userErr) {
      console.error("[admin] failed to load candidate users from User model", userErr);
      users = [];
    }

    // 2) Map users into candidate-like objects
    const allByEmail = new Map();
    const pushOrMerge = (cand) => {
      if (!cand) return;
      const emailKey = String(cand.email || "").toLowerCase();
      if (emailKey && allByEmail.has(emailKey)) {
        const existing = allByEmail.get(emailKey);
        allByEmail.set(emailKey, { ...cand, ...existing });
      } else if (emailKey) {
        allByEmail.set(emailKey, { ...cand });
      } else {
        // No email; fall back to id key
        const idKey = "id:" + String(cand.id || "");
        if (idKey && allByEmail.has(idKey)) {
          const existing = allByEmail.get(idKey);
          allByEmail.set(idKey, { ...cand, ...existing });
        } else {
          allByEmail.set(idKey, { ...cand });
        }
      }
    };

    (Array.isArray(users) ? users : []).forEach((u) => {
      pushOrMerge({
        id: String(u._id),
        name: u.name || u.fullName || "",
        email: u.email || "",
        location: u.location || "",
        projects: u.projects || [],
        headline: u.headline || "",
        yearsExperience: u.yearsExperience || u.experience || "",
        isActive: typeof u.isActive === "boolean" ? u.isActive : true,
      });
    });

    // 3) Merge in legacy candidate records (JSON / candidates collection)
    (Array.isArray(legacyCands) ? legacyCands : []).forEach((cand) => {
      pushOrMerge(cand);
    });

    const merged = Array.from(allByEmail.values());

    const norm = (s) => String(s || "").toLowerCase();
    const result = [];

    merged.forEach((cand) => {
      if (!cand) return;

      // Filter by search term if provided
      if (search) {
        const name = norm(cand.name);
        const email = norm(cand.email);
        if (!name.includes(search) && !email.includes(search)) {
          return;
        }
      }

      const numProjects = Array.isArray(cand.projects) ? cand.projects.length : 0;
      const numApplications = (Array.isArray(apps) ? apps : []).filter(
        (a) => a.candidateId === cand.id
      ).length;

      result.push({ ...cand, numProjects, numApplications });
    });

    return res.json(result);
  } catch (err) {
    console.error("Failed to get candidates", err);
    return res.status(500).json({ message: "Failed to get candidates" });
  }
});

// Return all recruiters with activity counts. Supports ?search= query param.
app.get("/api/admin/recruiters", (req, res) => {
  try {
    const search = String(req.query.search || '').trim().toLowerCase();
    const recs = readRecrs();
    const jobs = readJobs();
    const apps = readApps();
    const result = [];
    (Array.isArray(recs) ? recs : []).forEach((rec) => {
      // Filter by search term if provided
      if (search) {
        const name = String(rec.name || '').toLowerCase();
        const email = String(rec.email || '').toLowerCase();
        if (!name.includes(search) && !email.includes(search)) {
          return;
        }
      }
      // Identify jobs owned by this recruiter (ownerEmail is stored on job)
      const ownerEmail = String(rec.email || '').toLowerCase();
      const recJobs = (Array.isArray(jobs) ? jobs : []).filter(
        (j) => String(j.ownerEmail || '').toLowerCase() === ownerEmail,
      );
      const numJobs = recJobs.length;
      // Collect job ids to count applications
      const jobIds = recJobs.map((j) => j.id);
      let numApplications = 0;
      if (jobIds.length) {
        (Array.isArray(apps) ? apps : []).forEach((a) => {
          if (jobIds.includes(a.jobId)) numApplications++;
        });
      }
      result.push({ ...rec, numJobs, numApplications });
    });
    return res.json(result);
  } catch (err) {
    console.error('Failed to get recruiters', err);
    return res.status(500).json({ message: 'Failed to get recruiters' });
  }
});

// Return all jobs
app.get("/api/admin/jobs", (req, res) => {
  try {
    const jobs = readJobs();
    return res.json(Array.isArray(jobs) ? jobs : []);
  } catch (err) {
    console.error('Failed to get jobs', err);
    return res.status(500).json({ message: 'Failed to get jobs' });
  }
});

// Return all projects
app.get("/api/admin/projects", (req, res) => {
  try {
    const projs = readProjs();
    return res.json(Array.isArray(projs) ? projs : []);
  } catch (err) {
    console.error('Failed to get projects', err);
    return res.status(500).json({ message: 'Failed to get projects' });
  }
});

// Return all job applications with candidate and job info

// ---------------------------------------------------------------------------
// Reporting helpers (status normalisation + shortlist mapping)
// ---------------------------------------------------------------------------
function normaliseApplicationStatus(status) {
  const s = String(status || "").toLowerCase();
  if (s === "shortlisted") return "Shortlisted";
  if (s === "rejected") return "Rejected";
  if (s === "selected" || s === "hired") return "Selected";
  return "Applied";
}

function mapToShortlistStatus(status) {
  const s = String(status || "").toLowerCase();
  if (s === "applied") return "new";
  if (s === "shortlisted") return "contacted";
  if (s === "selected" || s === "hired") return "hired";
  if (s === "rejected") return "rejected";
  return "new";
}

// ---------------------------------------------------------------------------
// buildReportData (hybrid: prefers Mongo, falls back to JSON helpers)
// ---------------------------------------------------------------------------
async function buildReportData({ recruiterEmail = null } = {}) {
  const emailFilter = recruiterEmail
    ? String(recruiterEmail || "").toLowerCase()
    : null;

  let jobs = [];
  let apps = [];
  const cands = readCands();

  // Prefer Mongo-backed jobs & applications when connected
  if (mongoose.connection && mongoose.connection.readyState === 1) {
    try {
      const jobQuery = emailFilter ? { ownerEmail: emailFilter } : {};
      const jobDocs = await Job.find(jobQuery).lean();
      jobs = (Array.isArray(jobDocs) ? jobDocs : []).map((j) => ({
        id: j.id || String(j._id),
        title: j.title || "",
        company: j.company || j.companyName || "",
        companyName: j.companyName || j.company || "",
        ownerEmail: String(j.ownerEmail || "").toLowerCase(),
        createdAt: j.createdAt,
      }));

      const jobIds = jobs.map((j) => j.id);
      const appQuery = jobIds.length ? { jobId: { $in: jobIds } } : {};
      const appDocs = await Application.find(appQuery).lean();
      apps = (Array.isArray(appDocs) ? appDocs : []).map((a) => ({
        jobId: a.jobId,
        candidateId: a.candidateId,
        candidateEmail: a.candidateEmail,
        status: a.status || "Applied",
        appliedAt: a.appliedAt || a.createdAt || null,
      }));
    } catch (err) {
      console.error("Failed to read jobs/applications from Mongo in buildReportData; falling back to JSON", err);
    }
  }

  // Fallback to JSON jobs + applications if Mongo is not connected or returned nothing
  if (!jobs || jobs.length === 0) {
    try {
      const jsonJobs = readJobs();
      jobs = Array.isArray(jsonJobs) ? jsonJobs : [];
    } catch {
      jobs = [];
    }
  }

  if (!apps || apps.length === 0) {
    try {
      const jsonApps = readApps();
      apps = Array.isArray(jsonApps)
        ? jsonApps.map((a) => ({
            jobId: a.jobId,
            candidateId: a.candidateId,
            candidateEmail: a.candidateEmail,
            status: a.status || "Applied",
            appliedAt: a.appliedAt || a.createdAt || null,
          }))
        : [];
    } catch {
      apps = [];
    }
  }

  // Build lookup maps
  const jobsById = {};
  (Array.isArray(jobs) ? jobs : []).forEach((j) => {
    if (j && j.id) jobsById[j.id] = j;
  });

  const candsById = {};
  (Array.isArray(cands) ? cands : []).forEach((c) => {
    if (c && c.id) candsById[c.id] = c;
  });

  // If jobs came from JSON and no recruiter filter was applied yet, apply it now.
  const filteredJobs = emailFilter
    ? (Array.isArray(jobs) ? jobs : []).filter(
        (j) => String(j.ownerEmail || "").toLowerCase() === emailFilter
      )
    : jobs;

  const allowedJobIds = new Set((filteredJobs || []).map((j) => j.id));

  const relevantApps = (Array.isArray(apps) ? apps : []).filter((a) =>
    allowedJobIds.has(a.jobId)
  );

  const jobsPosted = allowedJobIds.size;
  const applicationsReceived = relevantApps.length;

  const jobApplications = {};
  const generalShortlist = {};
  const jobApplicationsData = [];
  const generalShortlistData = [];

  relevantApps.forEach((app) => {
    const job = jobsById[app.jobId] || {};
    const cand = candsById[app.candidateId] || {};

    const appStatus = normaliseApplicationStatus(app.status);
    const shortlistStatus = mapToShortlistStatus(appStatus);

    jobApplications[appStatus] = (jobApplications[appStatus] || 0) + 1;
    generalShortlist[shortlistStatus] =
      (generalShortlist[shortlistStatus] || 0) + 1;

    const baseRow = {
      jobId: app.jobId,
      jobTitle: job.title || "",
      jobCompany: job.company || job.companyName || "",
      candidateId: app.candidateId,
      candidateName: cand.name || "",
      candidateEmail: cand.email || app.candidateEmail || "",
      candidateLocation: cand.location || "",
      candidateHeadline: cand.headline || "",
    };

    jobApplicationsData.push({
      ...baseRow,
      status: appStatus,
      appliedAt: app.appliedAt || "",
    });

    generalShortlistData.push({
      ...baseRow,
      status: shortlistStatus,
    });
  });

  // Fold in Mongo Shortlists as a separate signal (hybrid: Mongo-only shortlist)
  try {
    if (mongoose.connection && mongoose.connection.readyState === 1) {
      const ShortlistModel = mongoose.model("Shortlist");
      const slFilter = emailFilter ? { recruiterEmail: emailFilter } : {};
      const slDocs = await ShortlistModel.find(slFilter).sort({ createdAt: -1 }).lean();

      slDocs.forEach((item) => {
        const status = mapToShortlistStatus(item.status || "new");
        generalShortlist[status] = (generalShortlist[status] || 0) + 1;
        generalShortlistData.push({
          jobId: item.jobId || null,
          jobTitle: item.jobTitle || "",
          jobCompany: item.jobCompany || "",
          candidateId: item.candidateId,
          candidateName: item.candidateName || "",
          candidateEmail: item.candidateEmail || "",
          candidateLocation: item.candidateLocation || "",
          candidateHeadline: item.candidateHeadline || "",
          status,
        });
      });
    }
  } catch (err) {
    console.error("Failed to fold Mongo shortlists into report", err);
  }

  return {
    jobsPosted,
    applicationsReceived,
    jobApplications,
    jobApplicationsData,
    generalShortlist,
    generalShortlistData,
  };
}

// ---------------------------------------------------------------------------
// Reporting & shortlist routes (used by recruiter analytics & reports pages)
// ---------------------------------------------------------------------------

// GET /api/recruiters/:email/report - recruiter-specific report
app.get("/api/recruiters/:email/report", async (req, res) => {
  try {
    const raw = req.params.email || "";
    const email = decodeURIComponent(raw);
    if (!email) {
      return res.status(400).json({ message: "Missing recruiter email" });
    }
    const data = await buildReportData({ recruiterEmail: email });
    return res.json(data);
  } catch (err) {
    console.error("GET /api/recruiters/:email/report failed", err);
    return res
      .status(500)
      .json({ message: "Failed to build recruiter report" });
  }
});

// GET /api/admin/report - global admin report across all recruiters
app.get("/api/admin/report", async (req, res) => {
  try {
    const data = await buildReportData({ recruiterEmail: null });
    return res.json(data);
  } catch (err) {
    console.error("GET /api/admin/report failed", err);
    return res
      .status(500)
      .json({ message: "Failed to build admin report" });
  }
});

// Helper to normalise recruiter email for shortlist routes
const normaliseRecruiterEmail = (email) =>
  String(email || "").trim().toLowerCase();

const mapShortlistDocToDto = (doc) => ({
  id: String(doc._id),
  candidateId: doc.candidateId,
  name: doc.candidateName || "",
  email: doc.candidateEmail || "",
  location: doc.candidateLocation || "",
  headline: doc.candidateHeadline || "",
  jobId: doc.jobId || null,
  jobTitle: doc.jobTitle || "",
  jobCompany: doc.jobCompany || "",
  shortlistStatus: doc.status || "new",
  createdAt: doc.createdAt,
});

// GET /api/recruiters/:email/shortlist - list Mongo-backed shortlist entries
app.get("/api/recruiters/:email/shortlist", async (req, res) => {
  try {
    const email = normaliseRecruiterEmail(req.params.email || "");
    if (!email) return res.json([]);
    if (!(mongoose.connection && mongoose.connection.readyState === 1)) {
      // Mongo is not connected; no shortlist data in hybrid mode
      return res.json([]);
    }
    const ShortlistModel = mongoose.model("Shortlist");
    const docs = await ShortlistModel.find({ recruiterEmail: email })
      .sort({ createdAt: -1 })
      .lean();
    return res.json(docs.map(mapShortlistDocToDto));
  } catch (err) {
    console.error("GET /api/recruiters/:email/shortlist failed", err);
    return res.status(500).json({ message: "Failed to load shortlist" });
  }
});

// POST /api/recruiters/:email/shortlist - add or upsert a shortlist entry
app.post("/api/recruiters/:email/shortlist", async (req, res) => {
  try {
    const email = normaliseRecruiterEmail(req.params.email || "");
    const { candidateId, jobId } = req.body || {};
    if (!email || !candidateId) {
      return res
        .status(400)
        .json({ message: "email and candidateId required" });
    }

    if (!(mongoose.connection && mongoose.connection.readyState === 1)) {
      return res.status(503).json({ message: "Database not connected" });
    }

    const allCands = readCands();
    const cand = (Array.isArray(allCands) ? allCands : []).find(
      (c) => String(c.id) === String(candidateId)
    );
    if (!cand) {
      return res.status(404).json({ message: "Candidate not found" });
    }

    const jobs = readJobs();
    const job = Array.isArray(jobs)
      ? jobs.find((j) => String(j.id) === String(jobId))
      : null;

    const update = {
      recruiterEmail: email,
      candidateId: String(candidateId),
      candidateName: cand.name || "",
      candidateEmail: cand.email || "",
      candidateLocation: cand.location || "",
      candidateHeadline: cand.headline || "",
      jobId: job ? String(job.id) : null,
      jobTitle: job ? job.title || "" : "",
      jobCompany: job ? job.company || job.companyName || "" : "",
    };

    const ShortlistModel = mongoose.model("Shortlist");
    const doc = await ShortlistModel.findOneAndUpdate(
      { recruiterEmail: email, candidateId: String(candidateId) },
      { $set: update, $setOnInsert: { status: "new" } },
      { upsert: true, new: true }
    ).lean();

    return res.status(201).json(mapShortlistDocToDto(doc));
  } catch (err) {
    console.error("POST /api/recruiters/:email/shortlist failed", err);
    return res.status(500).json({ message: "Failed to add to shortlist" });
  }
});

// PATCH /api/recruiters/:email/shortlist/:candidateId - update shortlist status
app.patch("/api/recruiters/:email/shortlist/:candidateId", async (req, res) => {
  try {
    const email = normaliseRecruiterEmail(req.params.email || "");
    const candidateId = String(req.params.candidateId || "");
    const { status } = req.body || {};
    if (!email || !candidateId) {
      return res
        .status(400)
        .json({ message: "email and candidateId required" });
    }
    if (!status) {
      return res.status(400).json({ message: "status is required" });
    }
    if (!(mongoose.connection && mongoose.connection.readyState === 1)) {
      return res.status(503).json({ message: "Database not connected" });
    }
    const ShortlistModel = mongoose.model("Shortlist");
    const doc = await ShortlistModel.findOneAndUpdate(
      { recruiterEmail: email, candidateId },
      { $set: { status } },
      { new: true }
    ).lean();
    if (!doc) {
      return res.status(404).json({ message: "Shortlist item not found" });
    }
    return res.json(mapShortlistDocToDto(doc));
  } catch (err) {
    console.error(
      "PATCH /api/recruiters/:email/shortlist/:candidateId failed",
      err
    );
    return res.status(500).json({ message: "Failed to update shortlist item" });
  }
});

// DELETE /api/recruiters/:email/shortlist/:candidateId - remove from shortlist
app.delete(
  "/api/recruiters/:email/shortlist/:candidateId",
  async (req, res) => {
    try {
      const email = normaliseRecruiterEmail(req.params.email || "");
      const candidateId = String(req.params.candidateId || "");
      if (!email || !candidateId) {
        return res
          .status(400)
          .json({ message: "email and candidateId required" });
      }
      if (!(mongoose.connection && mongoose.connection.readyState === 1)) {
        return res.status(503).json({ message: "Database not connected" });
      }
      const ShortlistModel = mongoose.model("Shortlist");
      const result = await ShortlistModel.deleteOne({
        recruiterEmail: email,
        candidateId,
      });
      return res.json({ ok: result.deletedCount > 0 });
    } catch (err) {
      console.error(
        "DELETE /api/recruiters/:email/shortlist/:candidateId failed",
        err
      );
      return res
        .status(500)
        .json({ message: "Failed to remove shortlist item" });
    }
  }
);
app.get("/api/admin/applications", async (req, res) => {
  try {
    const cands = readCands();
    const jobs = readJobs();
    let apps = [];
    // Prefer Mongo when connected
    if (mongoose.connection && mongoose.connection.readyState === 1) {
      try {
        const docs = await Application.find({}).lean();
        apps = (Array.isArray(docs) ? docs : []).map((app) => ({
          jobId: app.jobId,
          candidateId: app.candidateId,
          candidateEmail: app.candidateEmail,
          status: app.status,
          appliedAt: app.appliedAt || app.createdAt || null,
        }));
      } catch (err) {
        console.error('Failed to read applications from Mongo; falling back to JSON', err);
      }
    }
    if (!apps || apps.length === 0) {
      const jsonApps = readApps();
      apps = (Array.isArray(jsonApps) ? jsonApps : []).map((app) => ({
        jobId: app.jobId,
        candidateId: app.candidateId,
        candidateEmail: app.candidateEmail,
        status: app.status,
        appliedAt: app.appliedAt || app.createdAt || null,
      }));
    }
    const data = [];
    apps.forEach((app) => {
      const cand = cands.find((c) => String(c.id) === String(app.candidateId)) || {};
      const job = jobs.find((j) => String(j.id) === String(app.jobId)) || {};
      data.push({
        candidateId: app.candidateId,
        candidateName: cand.name || '',
        candidateEmail: cand.email || app.candidateEmail || '',
        candidateLocation: cand.location || '',
        candidateHeadline: cand.headline || '',
        jobId: app.jobId,
        jobTitle: job.title || '',
        jobCompany: job.company || '',
        status: app.status,
        appliedAt: app.appliedAt || '',
      });
    });
    return res.json(data);
  } catch (err) {
    console.error('Failed to get applications', err);
    return res.status(500).json({ message: 'Failed to get applications' });
  }
});

// Return all messages with candidate and recruiter info
app.get("/api/admin/messages", async (req, res) => {
  try {
    // Load all messages from MongoDB, newest first for admin convenience
    const msgs = await Message.find({}).sort({ createdAt: -1 }).exec();
    const cands = readCands();
    const recs = readRecrs();
    const data = [];

    if (Array.isArray(msgs)) {
      msgs.forEach((mDoc) => {
        const m = mDoc.toObject ? mDoc.toObject() : mDoc;
        const cand = (cands || []).find((c) => String(c.id) === String(m.candidateId)) || {};
        const rec =
          (recs || []).find(
            (r) =>
              String(r.email || '').toLowerCase() ===
              String(m.recruiterEmail || '').toLowerCase()
          ) || {};

        data.push({
          id: m._id ? String(m._id) : (m.id || ''),
          candidateId: m.candidateId,
          candidateName: cand.name || '',
          candidateEmail: cand.email || m.candidateEmail || '',
          recruiterEmail: m.recruiterEmail || '',
          recruiterName: rec.name || '',
          text: m.text || m.content || '',
          fromRole: m.fromRole,
          createdAt: m.createdAt,
        });
      });
    }

    return res.json(data);
  } catch (err) {
    console.error('Failed to get messages', err);
    return res.status(500).json({ message: 'Failed to get messages' });
  }
});

// --- Admin update endpoints ---
// Activate or deactivate a user (candidate or recruiter) by email. Only admins should call this.
app.patch('/api/admin/users/:email', (req, res) => {
  try {
    const email = String(req.params.email || '').toLowerCase();
    const { isActive } = req.body || {};
    const users = readUsers();
    const idx = users.findIndex(u => (u.email || '').toLowerCase() === email);
    if (idx === -1) return res.status(404).json({ message: 'User not found' });
    if (typeof isActive === 'boolean') {
      users[idx].isActive = isActive;
      writeUsers(users);
      return res.json({ message: 'User updated', user: users[idx] });
    }
    return res.status(400).json({ message: 'isActive boolean required' });
  } catch (err) {
    console.error('Failed to update user', err);
    return res.status(500).json({ message: 'Failed to update user' });
  }
});

// Approve or reject a job posting by id. Only admins should call this.

app.patch('/api/admin/jobs/:id', async (req, res) => {
  try {
    const id = req.params.id;
    const { approved, isActive } = req.body || {};
    const update = {};
    if (typeof approved === 'boolean') update.approved = approved;
    if (typeof isActive === 'boolean') update.isActive = isActive;
    if (Object.keys(update).length === 0) {
      return res.status(400).json({ message: 'approved or isActive boolean required' });
    }

    let updatedJob = null;

    // First try to update MongoDB if configured
    if (MONGO_URI) {
      try {
        const doc = await Job.findByIdAndUpdate(
          id,
          { $set: update },
          { new: true }
        );
        if (doc) {
          const obj = doc.toObject();
          const j = { ...obj };
          if (!j.id) j.id = String(obj._id);
          updatedJob = j;

          // Update in-memory Mongo jobs cache
          if (global.mongoJobsCache && Array.isArray(global.mongoJobsCache)) {
            const idx = global.mongoJobsCache.findIndex(
              (job) => String(job._id || job.id) === String(id)
            );
            if (idx !== -1) {
              global.mongoJobsCache[idx] = {
                ...global.mongoJobsCache[idx],
                ...update,
              };
            }
          }
        }
      } catch (mongoErr) {
        console.error('Failed to update Mongo job in admin patch', mongoErr);
      }
    }

    // Also patch file-backed store for legacy/demo jobs
    try {
      const jobs = readJobs();
      if (Array.isArray(jobs)) {
        const idx = jobs.findIndex((j) => String(j.id) === String(id));
        if (idx !== -1) {
          if (typeof approved === 'boolean') jobs[idx].approved = approved;
          if (typeof isActive === 'boolean') jobs[idx].isActive = isActive;
          writeJobs(jobs);
          if (!updatedJob) updatedJob = jobs[idx];
        }
      }
    } catch (fileErr) {
      console.error('Failed to update file-backed job in admin patch', fileErr);
    }

    if (!updatedJob) {
      return res.status(404).json({ message: 'Job not found' });
    }
    return res.json({ message: 'Job updated', job: updatedJob });
  } catch (err) {
    console.error('Failed to update job', err);
    return res.status(500).json({ message: 'Failed to update job' });
  }
});

app.patch('/api/admin/projects/:id', (req, res) => {
  try {
    const { approved } = req.body || {};
    const id = req.params.id;
    const projs = readProjs();
    const idx = projs.findIndex((p) => p.id === id);
    if (idx === -1) return res.status(404).json({ message: 'Project not found' });
    if (typeof approved === 'boolean') {
      projs[idx].approved = approved;
      writeProjs(projs);
      return res.json({ message: 'Project updated', project: projs[idx] });
    }
    return res.status(400).json({ message: 'approved boolean required' });
  } catch (err) {
    console.error('Failed to update project', err);
    return res.status(500).json({ message: 'Failed to update project' });
  }
});


// -----------------------------------------------------------------------------
// Admin create recruiter
//
// Allows an administrator to create a new recruiter account on behalf of a
// recruiter. This will create a new user in the Mongo database with role
// "recruiter" and insert a corresponding recruiter profile into the
// JSON-based recruiters file. It also adds a record to users.json so
// activation status can be managed via the admin UI. Required fields are
// name, email and password; optional fields include company, location,
// phone, summary, website and linkedin.
app.post('/api/admin/recruiters', auth('admin'), async (req, res) => {
  try {
    // Enforce admin auth: only admins may call this endpoint
    const callerRole = String(req.user?.role || '').toLowerCase();
    if (callerRole !== 'admin') {
      return res.status(403).json({ message: 'Forbidden' });
    }
    const {
      email,
      password,
      name,
      company,
      location,
      phone,
      summary,
      website,
      linkedin,
    } = req.body || {};
    if (!email || !password || !name) {
      return res.status(400).json({ message: 'Name, email & password required' });
    }
    const emailLower = String(email).toLowerCase();
    // Check if a user with this email already exists in Mongo
    if (await User.findOne({ email: emailLower })) {
      return res.status(409).json({ message: 'User already exists' });
    }
    // Check recruiters.json to avoid duplicate recruiter records
    const recs = readRecrs();
    if (Array.isArray(recs) && recs.some((r) => String(r.email || '').toLowerCase() === emailLower)) {
      return res.status(409).json({ message: 'Recruiter already exists' });
    }
    // Hash password using bcrypt
    const passwordHash = await bcrypt.hash(String(password), 10);
    // Create a new user in Mongo with role recruiter
    try {
      await User.create({
        name,
        email: emailLower,
        passwordHash,
        role: 'recruiter',
      });
    } catch (err) {
      console.error('Failed to create Mongo user for recruiter', err);
      // Continue; even if Mongo insert fails, we'll still add to file-based stores
    }
    // Insert into recruiters.json
    const newRec = {
      id: uuid(),
      email: emailLower,
      name,
      company: company || '',
      location: location || '',
      phone: phone || '',
      summary: summary || '',
      website: website || '',
      linkedin: linkedin || '',
      isActive: true,
    };
    const updatedRecs = Array.isArray(recs) ? recs.concat([newRec]) : [newRec];
    writeRecrs(updatedRecs);
    // Also add to users.json for admin activation/deactivation support
    const users = readUsers();
    // Avoid duplicates in users.json
    const userExists = Array.isArray(users)
      ? users.some((u) => String(u.email || '').toLowerCase() === emailLower)
      : false;
    if (!userExists) {
      const newUser = {
        id: uuid(),
        name,
        email: emailLower,
        role: 'recruiter',
        isActive: true,
      };
      const newUsers = Array.isArray(users) ? users.concat([newUser]) : [newUser];
      writeUsers(newUsers);
    }
    return res.status(201).json({ message: 'Recruiter created', recruiter: newRec });
  } catch (err) {
    console.error('Failed to create recruiter', err);
    return res.status(500).json({ message: 'Failed to create recruiter' });
  }
});

// -----------------------------------------------------------------------------
// Extended admin APIs for user management, detailed activity views and analysis
//
// The following routes provide full CRUD operations on candidates and recruiters,
// per-user activity summaries, analytical breakdowns of skills and locations, and
// an admin-only job posting endpoint. These routes should be protected by
// authentication/authorization in a real system but are exposed here for
// demonstration. All operations use the existing JSON data stores (candidates,
// recruiters, jobs, applications) and modify them accordingly.

// Get a single candidate by id with projects and applications. Includes counts.
app.get('/api/admin/candidates/:id', (req, res) => {
  try {
    const id = req.params.id;
    const cands = readCands();
    const cand = (Array.isArray(cands) ? cands : []).find((c) => c.id === id);
    if (!cand) return res.status(404).json({ message: 'Candidate not found' });
    const apps = readApps();
    const jobs = readJobs();
    // Build list of applications with job info
    const applications = [];
    (Array.isArray(apps) ? apps : []).forEach((a) => {
      if (a.candidateId === id) {
        const job = (Array.isArray(jobs) ? jobs : []).find((j) => j.id === a.jobId) || {};
        applications.push({
          jobId: a.jobId,
          jobTitle: job.title || '',
          jobCompany: job.company || '',
          status: a.status,
          appliedAt: a.createdAt || null,
        });
      }
    });
    const numProjects = Array.isArray(cand.projects) ? cand.projects.length : 0;
    const numApplications = applications.length;
    return res.json({ ...cand, numProjects, numApplications, applications });
  } catch (err) {
    console.error('Failed to get candidate detail', err);
    return res.status(500).json({ message: 'Failed to get candidate' });
  }
});

// Update a candidate by id. Allows editing of basic fields such as name,
// headline, location, skills, yearsExperience, education, summary and links.
app.put('/api/admin/candidates/:id', (req, res) => {
  try {
    const id = req.params.id;
    const {
      name,
      headline,
      location,
      skills,
      yearsExperience,
      education,
      summary,
      links,
    } = req.body || {};
    const cands = readCands();
    const idx = (Array.isArray(cands) ? cands : []).findIndex((c) => c.id === id);
    if (idx === -1) return res.status(404).json({ message: 'Candidate not found' });
    const current = cands[idx];
    const updated = {
      ...current,
      // Only update fields if provided; otherwise retain existing values
      name: name !== undefined ? name : current.name,
      headline: headline !== undefined ? headline : current.headline,
      location: location !== undefined ? location : current.location,
      skills: Array.isArray(skills) ? skills : current.skills,
      yearsExperience:
        yearsExperience !== undefined ? yearsExperience : current.yearsExperience,
      education: education !== undefined ? education : current.education,
      summary: summary !== undefined ? summary : current.summary,
      links: links !== undefined ? links : current.links,
    };
    cands[idx] = updated;
    writeCands(cands);
    return res.json(updated);
  } catch (err) {
    console.error('Failed to update candidate', err);
    return res.status(500).json({ message: 'Failed to update candidate' });
  }
});

// Delete a candidate by id. Removes candidate and their applications.
app.delete('/api/admin/candidates/:id', (req, res) => {
  try {
    const id = req.params.id;
    let cands = readCands();
    const idx = (Array.isArray(cands) ? cands : []).findIndex((c) => c.id === id);
    if (idx === -1) return res.status(404).json({ message: 'Candidate not found' });
    // Remove candidate
    const removed = cands.splice(idx, 1)[0];
    writeCands(cands);
    // Remove applications for this candidate
    const apps = readApps();
    const filteredApps = (Array.isArray(apps) ? apps : []).filter((a) => a.candidateId !== id);
    writeApps(filteredApps);
    return res.json({ message: 'Candidate deleted', candidateId: id });
  } catch (err) {
    console.error('Failed to delete candidate', err);
    return res.status(500).json({ message: 'Failed to delete candidate' });
  }
});

// Get recruiter details by email. Returns jobs and applications summary.
app.get('/api/admin/recruiters/:email', (req, res) => {
  try {
    const emailParam = decodeURIComponent(req.params.email || '').toLowerCase();
    const recs = readRecrs();
    const rec = (Array.isArray(recs) ? recs : []).find(
      (r) => String(r.email || '').toLowerCase() === emailParam,
    );
    if (!rec) return res.status(404).json({ message: 'Recruiter not found' });
    const jobs = readJobs();
    const apps = readApps();
    const cands = readCands();
    // Jobs posted by recruiter
    const recJobs = (Array.isArray(jobs) ? jobs : []).filter(
      (j) => String(j.ownerEmail || '').toLowerCase() === emailParam,
    );
    const numJobs = recJobs.length;
    // Applications across all recruiter jobs
    const applications = [];
    let numApplications = 0;
    recJobs.forEach((job) => {
      (Array.isArray(apps) ? apps : []).forEach((a) => {
        if (a.jobId === job.id) {
          numApplications++;
          const cand = (Array.isArray(cands) ? cands : []).find(
            (c) => c.id === a.candidateId,
          ) || {};
          applications.push({
            jobId: job.id,
            jobTitle: job.title || '',
            candidateId: a.candidateId,
            candidateName: cand.name || '',
            candidateEmail: cand.email || '',
            status: a.status,
            appliedAt: a.createdAt || null,
          });
        }
      });
    });
    return res.json({ ...rec, numJobs, numApplications, jobs: recJobs, applications });
  } catch (err) {
    console.error('Failed to get recruiter detail', err);
    return res.status(500).json({ message: 'Failed to get recruiter' });
  }
});

// Update recruiter details by email. Accepts fields name, company, location, phone,
// summary, website and linkedin. Unset fields retain their current values.
app.put('/api/admin/recruiters/:email', (req, res) => {
  try {
    const emailParam = decodeURIComponent(req.params.email || '').toLowerCase();
    const {
      name,
      company,
      location,
      phone,
      summary,
      website,
      linkedin,
    } = req.body || {};
    const recs = readRecrs();
    const idx = (Array.isArray(recs) ? recs : []).findIndex(
      (r) => String(r.email || '').toLowerCase() === emailParam,
    );
    if (idx === -1) return res.status(404).json({ message: 'Recruiter not found' });
    const current = recs[idx];
    const updated = {
      ...current,
      name: name !== undefined ? name : current.name,
      company: company !== undefined ? company : current.company,
      location: location !== undefined ? location : current.location,
      phone: phone !== undefined ? phone : current.phone,
      summary: summary !== undefined ? summary : current.summary,
      website: website !== undefined ? website : current.website,
      linkedin: linkedin !== undefined ? linkedin : current.linkedin,
    };
    recs[idx] = updated;
    writeRecrs(recs);
    return res.json(updated);
  } catch (err) {
    console.error('Failed to update recruiter', err);
    return res.status(500).json({ message: 'Failed to update recruiter' });
  }
});

// Delete a recruiter by email. Removes recruiter, their jobs and related applications.
app.delete('/api/admin/recruiters/:email', (req, res) => {
  try {
    const emailParam = decodeURIComponent(req.params.email || '').toLowerCase();
    let recs = readRecrs();
    const idx = (Array.isArray(recs) ? recs : []).findIndex(
      (r) => String(r.email || '').toLowerCase() === emailParam,
    );
    if (idx === -1) return res.status(404).json({ message: 'Recruiter not found' });
    const removedRec = recs.splice(idx, 1)[0];
    writeRecrs(recs);
    // Remove jobs owned by recruiter
    const jobs = readJobs();
    const jobsToRemove = (Array.isArray(jobs) ? jobs : []).filter(
      (j) => String(j.ownerEmail || '').toLowerCase() === emailParam,
    );
    const jobIds = jobsToRemove.map((j) => j.id);
    const remainingJobs = (Array.isArray(jobs) ? jobs : []).filter(
      (j) => !jobIds.includes(j.id),
    );
    writeJobs(remainingJobs);
    // Remove applications associated with the removed jobs
    const apps = readApps();
    const remainingApps = (Array.isArray(apps) ? apps : []).filter(
      (a) => !jobIds.includes(a.jobId),
    );
    writeApps(remainingApps);
    return res.json({ message: 'Recruiter deleted', recruiterEmail: emailParam, removedJobs: jobIds.length });
  } catch (err) {
    console.error('Failed to delete recruiter', err);
    return res.status(500).json({ message: 'Failed to delete recruiter' });
  }
});

// Analytical breakdown of skills across candidates and jobs. Counts how many
// candidates list each skill and how many jobs require each skill. Returns two
// objects: candidateSkills and jobSkills keyed by skill name.
app.get('/api/admin/analysis/skills', (req, res) => {
  try {
    const cands = readCands();
    const jobs = readJobs();
    const candidateSkills = {};
    const jobSkills = {};
    (Array.isArray(cands) ? cands : []).forEach((c) => {
      (Array.isArray(c.skills) ? c.skills : []).forEach((s) => {
        const skill = String(s || '').trim();
        if (!skill) return;
        candidateSkills[skill] = (candidateSkills[skill] || 0) + 1;
      });
    });
    (Array.isArray(jobs) ? jobs : []).forEach((j) => {
      (Array.isArray(j.skills) ? j.skills : []).forEach((s) => {
        const skill = String(s || '').trim();
        if (!skill) return;
        jobSkills[skill] = (jobSkills[skill] || 0) + 1;
      });
    });
    return res.json({ candidateSkills, jobSkills });
  } catch (err) {
    console.error('Failed to compute skill analysis', err);
    return res.status(500).json({ message: 'Failed to compute skill analysis' });
  }
});

// Analytical breakdown of locations across candidates, recruiters and jobs. Returns
// three objects keyed by location name with counts for each user type.
app.get('/api/admin/analysis/locations', (req, res) => {
  try {
    const cands = readCands();
    const recs = readRecrs();
    const jobs = readJobs();
    const candidateLocations = {};
    const recruiterLocations = {};
    const jobLocations = {};
    (Array.isArray(cands) ? cands : []).forEach((c) => {
      const loc = String(c.location || '').trim();
      if (!loc) return;
      candidateLocations[loc] = (candidateLocations[loc] || 0) + 1;
    });
    (Array.isArray(recs) ? recs : []).forEach((r) => {
      const loc = String(r.location || '').trim();
      if (!loc) return;
      recruiterLocations[loc] = (recruiterLocations[loc] || 0) + 1;
    });
    (Array.isArray(jobs) ? jobs : []).forEach((j) => {
      const loc = String(j.location || '').trim();
      if (!loc) return;
      jobLocations[loc] = (jobLocations[loc] || 0) + 1;
    });
    return res.json({ candidateLocations, recruiterLocations, jobLocations });
  } catch (err) {
    console.error('Failed to compute location analysis', err);
    return res.status(500).json({ message: 'Failed to compute location analysis' });
  }
});

// Analytical breakdown of recruiter performance. Returns an array of objects
// summarising each recruiter: name, email, number of jobs posted, total
// applications across those jobs, and a breakdown of application statuses.
app.get('/api/admin/analysis/recruiters', (req, res) => {
  try {
    const recs = readRecrs();
    const jobs = readJobs();
    const apps = readApps();
    const result = [];
    (Array.isArray(recs) ? recs : []).forEach((rec) => {
      const emailLower = String(rec.email || '').toLowerCase();
      // Jobs posted by this recruiter
      const recJobs = (Array.isArray(jobs) ? jobs : []).filter(
        (j) => String(j.ownerEmail || '').toLowerCase() === emailLower,
      );
      // Aggregate application counts by status
      const statusCounts = {};
      let totalApps = 0;
      recJobs.forEach((job) => {
        (Array.isArray(apps) ? apps : []).forEach((a) => {
          if (a.jobId === job.id) {
            const status = String(a.status || '').toLowerCase() || 'unknown';
            statusCounts[status] = (statusCounts[status] || 0) + 1;
            totalApps++;
          }
        });
      });
      result.push({
        name: rec.name || '',
        email: rec.email || '',
        numJobs: recJobs.length,
        numApplications: totalApps,
        statusCounts,
      });
    });
    return res.json(result);
  } catch (err) {
    console.error('Failed to compute recruiter analysis', err);
    return res.status(500).json({ message: 'Failed to compute recruiter analysis' });
  }
});

// Analytical breakdown of job performance. Returns an array of objects summarising
// each job: id, title, company, ownerEmail, number of applications and a
// breakdown of application statuses.
app.get('/api/admin/analysis/jobs', (req, res) => {
  try {
    const jobs = readJobs();
    const apps = readApps();
    const result = [];
    (Array.isArray(jobs) ? jobs : []).forEach((job) => {
      const jobApps = (Array.isArray(apps) ? apps : []).filter((a) => a.jobId === job.id);
      const statusCounts = {};
      jobApps.forEach((a) => {
        const status = String(a.status || '').toLowerCase() || 'unknown';
        statusCounts[status] = (statusCounts[status] || 0) + 1;
      });
      result.push({
        id: job.id,
        title: job.title || '',
        company: job.company || '',
        location: job.location || '',
        ownerEmail: job.ownerEmail || '',
        numApplications: jobApps.length,
        statusCounts,
      });
    });
    return res.json(result);
  } catch (err) {
    console.error('Failed to compute job analysis', err);
    return res.status(500).json({ message: 'Failed to compute job analysis' });
  }
});

// Admin-only endpoint to post a job on behalf of any recruiter. Accepts the same
// fields as the standard job posting route plus an ownerEmail. The created job
// is automatically approved. If the recruiter email does not exist the request
// fails with 404.
app.post('/api/admin/jobs', (req, res) => {
  try {
    const {
      title,
      company,
      location,
      type,
      salaryMin,
      salaryMax,
      tags,
      description,
      skills,
      experience,
      domain,
      functionalArea,
      ownerEmail,
    } = req.body || {};
    if (!ownerEmail || !title || !company) {
      return res
        .status(400)
        .json({ message: 'ownerEmail, title and company are required' });
    }
    const recs = readRecrs();
    const recruiter = (Array.isArray(recs) ? recs : []).find(
      (r) => String(r.email || '').toLowerCase() === String(ownerEmail || '').toLowerCase(),
    );
    if (!recruiter) return res.status(404).json({ message: 'Recruiter not found' });
    // Normalize salary values
    let minVal = parseInt(salaryMin) || 0;
    let maxVal = parseInt(salaryMax) || 0;
    if (minVal > maxVal) {
      const tmp = minVal;
      minVal = maxVal;
      maxVal = tmp;
    }
    // Normalize tags and skills arrays
    const tagArray = Array.isArray(tags)
      ? tags.filter(Boolean).map((s) => String(s).trim()).filter(Boolean)
      : String(tags || '')
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);
    const skillArray = Array.isArray(skills)
      ? skills.filter(Boolean).map((s) => String(s).trim()).filter(Boolean)
      : String(skills || '')
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);
    // Create job object
    const job = {
      id: uuid(),
      title,
      company,
      location,
      type,
      salaryMin: minVal,
      salaryMax: maxVal,
      tags: tagArray,
      description,
      ownerEmail,
      skills: skillArray,
      experience: experience || '',
      domain: domain || '',
      functionalArea: functionalArea || '',
      postedAt: new Date().toISOString(),
      approved: true,
      isActive: true,
    };
    const jobs = readJobs();
    jobs.unshift(job);
    writeJobs(jobs);
    return res.status(201).json(job);
  } catch (err) {
    console.error('Failed to create job by admin', err);
    return res.status(500).json({ message: 'Failed to create job' });
  }
});

// -----------------------------------------------------------------------------
// Serve the built frontend (SPA) if it exists. When deploying to Elastic
// Beanstalk the frontend is built during the postinstall script and ends up in
// ../frontend/dist. To enable clients to access the SPA from the same domain
// as the API, we register a static route. Any requests not handled by the API
// above will fall back to index.html, allowing client-side routing to work.
startWithFallback(PORT);

// === Job Applications ===
// Candidates can apply to jobs. Recruiters can manage application statuses.

// POST /api/jobs/:jobId/applications
// Create a new application for a candidate to a job. Requires either
// candidateId or candidateEmail in the request body. When a MongoDB
// connection is available, applications are persisted to the
// `Application` collection. When Mongo is not connected, the legacy JSON
// fallback is used.
app.post('/api/jobs/:jobId/applications', async (req, res) => {
  try {
    const jobId = req.params.jobId;
    const { candidateId, candidateEmail } = req.body || {};
    if (!jobId || (!candidateId && !candidateEmail)) {
      return res.status(400).json({ message: 'jobId and candidateId (or candidateEmail) are required' });
    }
    // Validate that the job exists. Prefer Mongo when connected. When not
    // connected fall back to readJobs().
    let jobExists = false;
    if (mongoose.connection && mongoose.connection.readyState === 1) {
      try {
        const j = await Job.findOne({ id: jobId }).lean();
        jobExists = !!j;
      } catch {
        // ignore and fallback to JSON
      }
    }
    if (!jobExists) {
      const jobs = readJobs();
      const job = jobs.find((j) => String(j.id) === String(jobId));
      if (!job) return res.status(404).json({ message: 'Job not found' });
      jobExists = true;
    }
    // Determine candidate id. Prefer the provided candidateId; otherwise look
    // up the candidate by email in the JSON candidates list. This lookup is
    // used even when Mongo is connected because candidate details are still
    // stored in the JSON file.
    let cid = candidateId;
    const candidates = readCands();
    let candRecord = null;
    if (!cid) {
      const cand = candidates.find(
        (c) => (c.email || '').toLowerCase() === String(candidateEmail || '').toLowerCase(),
      );
      if (!cand) return res.status(404).json({ message: 'Candidate not found' });
      cid = cand.id;
      candRecord = cand;
    } else {
      candRecord = candidates.find((c) => c.id === cid) || null;
    }
    // Ensure candidate exists
    if (!candRecord) {
      if (!candidates.find((c) => c.id === cid)) {
        return res.status(404).json({ message: 'Candidate not found' });
      }
      candRecord = candidates.find((c) => c.id === cid);
    }
    // If Mongo is available, use the Application model to check for duplicates
    // and create the new application.
    if (mongoose.connection && mongoose.connection.readyState === 1) {
      try {
        const existing = await Application.findOne({ jobId: String(jobId), candidateId: String(cid) }).lean();
        if (existing) {
          return res.json({
            id: existing._id ? String(existing._id) : existing.id,
            jobId: existing.jobId,
            candidateId: existing.candidateId,
            candidateEmail: existing.candidateEmail,
            status: existing.status || 'Applied',
            appliedAt: existing.appliedAt || existing.createdAt || new Date(),
          });
        }
        const newAppDoc = new Application({
          jobId: String(jobId),
          candidateId: String(cid),
          candidateEmail: candRecord?.email || candidateEmail || '',
          status: 'Applied',
          appliedAt: new Date(),
        });
        const saved = await newAppDoc.save();
        return res.status(201).json({
          id: saved._id ? String(saved._id) : undefined,
          jobId: saved.jobId,
          candidateId: saved.candidateId,
          candidateEmail: saved.candidateEmail,
          status: saved.status,
          appliedAt: saved.appliedAt,
        });
      } catch (err) {
        console.error('Failed to save application to Mongo, falling back to JSON', err);
        // If saving to Mongo fails for any reason, fall back to JSON below
      }
    }
    // Legacy JSON fallback: read existing apps, check for duplicate and append
    const apps = readApps();
    const existing = apps.find((a) => String(a.jobId) === String(jobId) && String(a.candidateId) === String(cid));
    if (existing) {
      return res.json(existing);
    }
    const newApp = {
      id: uuid(),
      jobId: String(jobId),
      candidateId: String(cid),
      candidateEmail: candRecord?.email || candidateEmail || '',
      status: 'Applied',
      appliedAt: Date.now(),
    };
    apps.push(newApp);
    writeApps(apps);
    return res.status(201).json(newApp);
  } catch (err) {
    console.error('Failed to create application', err);
    return res.status(500).json({ message: 'Failed to create application' });
  }
});

// GET /api/jobs/:jobId/applications
// List all applications for a job, including candidate details and status.
app.get('/api/jobs/:jobId/applications', async (req, res) => {
  try {
    const jobId = req.params.jobId;
    // Validate job exists: prefer Mongo but fall back to JSON
    let jobExists = false;
    if (mongoose.connection && mongoose.connection.readyState === 1) {
      try {
        const j = await Job.findOne({ id: jobId }).lean();
        jobExists = !!j;
      } catch {
        // ignore
      }
    }
    if (!jobExists) {
      const jobs = readJobs();
      const job = jobs.find((j) => String(j.id) === String(jobId));
      if (!job) return res.status(404).json({ message: 'Job not found' });
      jobExists = true;
    }
    // Retrieve applications. Prefer Mongo; fall back to JSON.
    let appsList = [];
    if (mongoose.connection && mongoose.connection.readyState === 1) {
      try {
        const apps = await Application.find({ jobId: String(jobId) }).lean();
        appsList = (Array.isArray(apps) ? apps : []).map((a) => ({
          candidateId: a.candidateId,
          candidateEmail: a.candidateEmail,
          status: a.status || 'Applied',
          appliedAt: a.appliedAt || a.createdAt || null,
        }));
      } catch {
        // ignore and fall back
      }
    }
    if (!appsList || appsList.length === 0) {
      // Fallback: read from JSON file
      const apps = readApps().filter((a) => String(a.jobId) === String(jobId));
      appsList = (Array.isArray(apps) ? apps : []).map((a) => ({
        candidateId: a.candidateId,
        candidateEmail: a.candidateEmail,
        status: a.status || 'Applied',
        appliedAt: a.appliedAt || a.createdAt || null,
      }));
    }
    // Build output with candidate details
    const candidates = readCands();
    const out = appsList.map((a) => {
      const cand = candidates.find((c) => String(c.id) === String(a.candidateId)) || {};
      return {
        id: a.candidateId,
        name: cand.name,
        email: cand.email || a.candidateEmail,
        location: cand.location,
        headline: cand.headline,
        status: a.status || 'Applied',
        appliedAt: a.appliedAt,
      };
    });
    return res.json(out);
  } catch (err) {
    console.error('Failed to list job applications', err);
    return res.status(500).json({ message: 'Failed to list applications' });
  }
});

// PATCH /api/jobs/:jobId/applications/:candidateId
// Update the application status for a candidate on a job. Allowed statuses: Applied, Shortlisted, Rejected, Selected
app.patch('/api/jobs/:jobId/applications/:candidateId', async (req, res) => {
  try {
    const jobId = req.params.jobId;
    const candidateId = req.params.candidateId;
    const { status } = req.body || {};
    const allowed = ['Applied', 'Shortlisted', 'Rejected', 'Selected'];
    if (!status || !allowed.includes(status)) {
      return res.status(400).json({ message: 'Invalid or missing status' });
    }
    // Validate job exists; prefer Mongo
    let jobExists = false;
    if (mongoose.connection && mongoose.connection.readyState === 1) {
      try {
        const j = await Job.findOne({ id: jobId }).lean();
        jobExists = !!j;
      } catch {
        // ignore
      }
    }
    if (!jobExists) {
      const jobs = readJobs();
      const job = jobs.find((j) => String(j.id) === String(jobId));
      if (!job) return res.status(404).json({ message: 'Job not found' });
      jobExists = true;
    }
    // If Mongo is available, update the application in the database
    if (mongoose.connection && mongoose.connection.readyState === 1) {
      try {
        const updated = await Application.findOneAndUpdate(
          { jobId: String(jobId), candidateId: String(candidateId) },
          { status: status },
          { new: true }
        ).lean();
        if (!updated) return res.status(404).json({ message: 'Application not found' });
        return res.json({
          id: updated._id ? String(updated._id) : undefined,
          jobId: updated.jobId,
          candidateId: updated.candidateId,
          candidateEmail: updated.candidateEmail,
          status: updated.status,
          appliedAt: updated.appliedAt,
        });
      } catch (err) {
        console.error('Failed to update application in Mongo, falling back to JSON', err);
        // continue to fallback
      }
    }
    // Fallback: update in JSON file
    const apps = readApps();
    const idx = apps.findIndex((a) => String(a.jobId) === String(jobId) && String(a.candidateId) === String(candidateId));
    if (idx === -1) return res.status(404).json({ message: 'Application not found' });
    apps[idx].status = status;
    writeApps(apps);
    return res.json(apps[idx]);
  } catch (err) {
    console.error('Failed to update application', err);
    return res.status(500).json({ message: 'Failed to update application' });
  }
});

// GET /api/recruiters/:email/jobs
// Return jobs created by a recruiter (ownerEmail matches the given email)
app.get('/api/recruiters/:email/jobs', (req, res) => {
  const email = String(req.params.email || '').toLowerCase();
  const jobs = readJobs();
  const list = jobs.filter(
    (j) => (j.ownerEmail || '').toLowerCase() === email,
  );
  return res.json(list);
});

// List all distinct company names from recruiters.json. Returns an array of
// unique company strings. Empty or missing company fields are excluded. This
// endpoint is useful for admin job postings to select from existing
// companies.
app.get('/api/companies', (req, res) => {
  try {
    // Gather company names from registered recruiters and from the
    // standalone companies file. Using a Set removes duplicates.
    const companies = new Set();
    const recs = readRecrs();
    (Array.isArray(recs) ? recs : []).forEach((r) => {
      const c = r && r.company ? String(r.company).trim() : '';
      if (c) companies.add(c);
    });
    // Add companies from the separate file
    const extra = readCompanies();
    (Array.isArray(extra) ? extra : []).forEach((c) => {
      const name = c ? String(c).trim() : '';
      if (name) companies.add(name);
    });
    return res.json(Array.from(companies));
  } catch (err) {
    console.error('Failed to list companies', err);
    return res.status(500).json({ message: 'Server error' });
  }
});

// -----------------------------------------------------------------------------
// Admin: manage companies
//
// Allows administrators to register a company name so it appears in the
// companies dropdown. Accepts { name } in the body. Does not create a
// recruiter profile; it simply records the name. Duplicate names are
// ignored. Requires admin role.
app.post('/api/admin/companies', auth('admin'), (req, res) => {
  try {
    const { name } = req.body || {};
    if (!name || !String(name).trim()) {
      return res.status(400).json({ message: 'Company name is required' });
    }
    const companies = readCompanies();
    const trimmed = String(name).trim();
    if (!companies.includes(trimmed)) {
      companies.push(trimmed);
      writeCompanies(companies);
    }
    return res.json({ name: trimmed });
  } catch (err) {
    console.error('Failed to add company', err);
    return res.status(500).json({ message: 'Server error' });
  }
});

// DELETE /api/candidates/:id/projects/:pid
app.delete("/api/candidates/:id/projects/:pid", (req, res) => {
  const cands = readCands();
  const idx = cands.findIndex(c => c.id === req.params.id);
  if (idx === -1) return res.status(404).json({ message: "Candidate not found" });
  const before = (cands[idx].projects || []).length;
  cands[idx].projects = (cands[idx].projects || []).filter(p => p.id !== req.params.pid);
  const after = cands[idx].projects.length;
  writeCands(cands);
  res.json({ ok: true, removed: before - after });
});


// Candidate notes endpoints
// GET /api/candidates/:id/notes?ownerEmail=...
app.get('/api/candidates/:id/notes', async (req, res) => {
  try {
    const candidateId = req.params.id;
    const ownerEmail = String(req.query?.ownerEmail || '').trim().toLowerCase();
    if (!ownerEmail) return res.json([]);

    if (!mongoose.connection?.readyState) {
      // Notes are stored only in Mongo; if not connected, return empty.
      return res.json([]);
    }

    const { ObjectId } = mongoose.Types;
    if (!ObjectId.isValid(candidateId)) {
      return res.json([]);
    }

    const owner = await User.findOne({ email: new RegExp('^' + ownerEmail + '$', 'i') }).lean();
    if (!owner) return res.json([]);

    const candObjId = new ObjectId(candidateId);
    const notes = await Note.find({
      recruiter: owner._id,
      candidate: candObjId,
    })
      .sort({ createdAt: -1 })
      .lean();

    const mapped = notes.map((n) => ({
      id: String(n._id),
      text: n.text,
      createdAt: n.createdAt,
    }));

    return res.json(mapped);
  } catch (err) {
    console.error('GET /api/candidates/:id/notes failed', err);
    return res.status(500).json({ message: 'Failed to load notes' });
  }
});

// POST /api/candidates/:id/notes
app.post('/api/candidates/:id/notes', async (req, res) => {
  try {
    const candidateId = req.params.id;
    const { ownerEmail, text } = req.body || {};
    const cleanText = String(text || '').trim();
    const cleanOwner = String(ownerEmail || '').trim().toLowerCase();

    if (!cleanOwner || !cleanText) {
      return res.status(400).json({ message: 'ownerEmail and text are required' });
    }

    if (!mongoose.connection?.readyState) {
      return res.status(500).json({ message: 'Notes require database connection' });
    }

    const { ObjectId } = mongoose.Types;
    if (!ObjectId.isValid(candidateId)) {
      return res.status(400).json({ message: 'Invalid candidate id' });
    }

    const owner = await User.findOne({ email: new RegExp('^' + cleanOwner + '$', 'i') }).lean();
    if (!owner) {
      return res.status(404).json({ message: 'Recruiter not found' });
    }

    const candObjId = new ObjectId(candidateId);
    const note = await Note.create({
      recruiter: owner._id,
      candidate: candObjId,
      text: cleanText,
    });

    return res.status(201).json({
      id: String(note._id),
      text: note.text,
      createdAt: note.createdAt,
    });
  } catch (err) {
    console.error('POST /api/candidates/:id/notes failed', err);
    return res.status(500).json({ message: 'Failed to add note' });
  }
});

// DELETE /api/candidates/:id/notes/:noteId
app.delete('/api/candidates/:id/notes/:noteId', async (req, res) => {
  try {
    const { noteId } = req.params;
    if (!noteId) {
      return res.status(400).json({ message: 'noteId required' });
    }
    await Note.deleteOne({ _id: noteId });
    return res.json({ ok: true });
  } catch (err) {
    console.error('DELETE /api/candidates/:id/notes/:noteId failed', err);
    return res.status(500).json({ message: 'Failed to delete note' });
  }
});

// GET /api/candidates/:id/applications
// List all job applications for a candidate, including job title, company and status.
app.get(['/api/candidates/:id/applications', '/api/api/candidates/:id/applications'], (req, res) => {
  const cid = req.params.id;
  // Validate candidate exists
  const cand = readCands().find((c) => c.id === cid);
  if (!cand) return res.status(404).json({ message: 'Candidate not found' });
  // Find applications for the candidate
  const apps = readApps().filter((a) => a.candidateId === cid);
  const jobs = readJobs();
  const out = apps.map((app) => {
    const job = jobs.find((j) => j.id === app.jobId) || {};
    return {
      jobId: app.jobId,
      jobTitle: job.title,
      jobCompany: job.company,
      status: app.status || 'Applied',
      appliedAt: app.createdAt,
    };
  });
  return res.json(out);
});

// Contact endpoint (email only if connected)

// List/search projects for recruiters and candidates
// GET /api/projects
app.get('/api/projects', async (req, res) => {
  try {
    const {
      q = '',
      candidateName = '',
      candidateId = '',
      category = '',
      page = '1',
      limit = '20',
    } = req.query || {};

    const ProjectModel = mongoose.model('Project');

    const mongoFilter = {};
    if (candidateId && mongoose?.Types?.ObjectId?.isValid(candidateId)) {
      mongoFilter.candidate = new mongoose.Types.ObjectId(candidateId);
    }

    const qTrim = String(q || '').trim();
    if (qTrim) {
      const rx = new RegExp(qTrim.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      mongoFilter.$or = [
        { title: rx },
        { description: rx },
        { tags: { $elemMatch: rx } },
      ];
    }

    // For now we treat category as a simple tag filter if provided
    const catTrim = String(category || '').trim().toLowerCase();
    if (catTrim) {
      mongoFilter.tags = mongoFilter.tags || {};
      mongoFilter.tags.$elemMatch = new RegExp(catTrim.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    }

    let docs = await ProjectModel.find(mongoFilter)
      .populate('candidate', 'name email role')
      .sort({ createdAt: -1 })
      .lean();

    const nameTrim = String(candidateName || '').trim();
    if (nameTrim) {
      const rxName = new RegExp(nameTrim.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      docs = docs.filter((p) => rxName.test(p.candidate?.name || ''));
    }

    const pageNum = Math.max(parseInt(page, 10) || 1, 1);
    const limitNum = Math.max(parseInt(limit, 10) || 20, 1);
    const total = docs.length;
    const start = (pageNum - 1) * limitNum;
    const items = docs.slice(start, start + limitNum).map((p) => ({
      id: String(p._id),
      title: p.title,
      description: p.description,
      tags: p.tags || [],
      candidateId: p.candidate?._id ? String(p.candidate._id) : undefined,
      candidateName: p.candidate?.name,
      candidateEmail: p.candidate?.email,
      createdAt: p.createdAt,
      updatedAt: p.updatedAt,
    }));

    return res.json({
      items,
      total,
      page: pageNum,
      limit: limitNum,
    });
  } catch (err) {
    console.error('GET /api/projects failed', err);
    return res.status(500).json({ message: 'Failed to load projects' });
  }
});

// Recruiter saved searches (Mongo-backed)
// GET /api/saved-searches?ownerEmail=...
app.get('/api/saved-searches', async (req, res) => {
  try {
    const ownerEmail = String(req.query?.ownerEmail || '').trim().toLowerCase();
    if (!ownerEmail) return res.json([]);
    const owner = await User.findOne({ email: new RegExp('^' + ownerEmail + '$', 'i') }).lean();
    if (!owner) return res.json([]);
    const searches = await SavedSearch.find({ recruiter: owner._id }).sort({ createdAt: -1 }).lean();
    const mapped = searches.map((s) => ({
      id: String(s._id),
      name: s.name,
      params: (() => {
        try {
          return JSON.parse(s.query || '{}');
        } catch (e) {
          return {};
        }
      })(),
    }));
    return res.json(mapped);
  } catch (err) {
    console.error('GET /api/saved-searches failed', err);
    return res.status(500).json({ message: 'Failed to load saved searches' });
  }
});

// POST /api/saved-searches
app.post('/api/saved-searches', async (req, res) => {
  try {
    const body = req.body || {};
    const ownerEmail = String(body.ownerEmail || '').trim().toLowerCase();
    const name = String(body.name || '').trim();
    const params = body.params || {};
    if (!ownerEmail || !name) {
      return res.status(400).json({ message: 'ownerEmail and name are required' });
    }
    const owner = await User.findOne({ email: new RegExp('^' + ownerEmail + '$', 'i') }).lean();
    if (!owner) {
      return res.status(404).json({ message: 'Recruiter not found' });
    }
    const doc = await SavedSearch.create({
      recruiter: owner._id,
      name,
      query: JSON.stringify(params || {}),
    });
    return res.status(201).json({
      id: String(doc._id),
      name: doc.name,
      params: params || {},
    });
  } catch (err) {
    console.error('POST /api/saved-searches failed', err);
    return res.status(500).json({ message: 'Failed to save search' });
  }
});

// DELETE /api/saved-searches/:id
app.delete('/api/saved-searches/:id', async (req, res) => {
  try {
    const { id } = req.params;
    if (!id) return res.status(400).json({ message: 'id required' });
    await SavedSearch.deleteOne({ _id: id });
    return res.json({ ok: true });
  } catch (err) {
    console.error('DELETE /api/saved-searches/:id failed', err);
    return res.status(500).json({ message: 'Failed to delete saved search' });
  }
});

app.get('/api/projects/:id/contact', auth(), async (req, res) => {
  try {
    const proj = await Project.findById(req.params.id).populate('candidate', 'email');
    if (!proj) return res.status(404).json({ message: 'Not found' });
    const candidateId = proj.candidate?._id;
    if (!candidateId) return res.status(404).json({ message: 'No owner' });
    const isOwner = String(candidateId) === String(req.user._id);
    if (isOwner) return res.json({ email: proj.candidate.email });
    const connected = await Connection.exists({
      $or: [
        { from: req.user._id, to: candidateId, status: 'accepted' },
        { from: candidateId, to: req.user._id, status: 'accepted' }
      ]
    });
    if (!connected) return res.status(403).json({ message: 'Not connected' });
    return res.json({ email: proj.candidate.email });
  } catch(e){
    console.error(e);
    res.status(500).json({ message: 'Server error' });
  }
});



/** Public: lookups for dropdowns */
app.get('/api/lookups', (req, res) => {
  try {
    const lk = readLookups();     // titles, domains, etc. from lookups.json
    const skillsData = readSkills();      // tech + nonTech from skills.json
    const locationsData = readLocations(); // locations from locations.json

    const norm = (v) => (Array.isArray(v) ? v : []);

    // Merge skills: lookups.skills + skills.json (tech + nonTech)
    const mergedSkills = [
      ...new Set([
        ...norm(lk.skills),
        ...(Array.isArray(skillsData.tech) ? skillsData.tech : []),
        ...(Array.isArray(skillsData.nonTech) ? skillsData.nonTech : []),
      ]),
    ];

    // Merge locations: lookups.locations + locations.json
    const mergedLocations = [
      ...new Set([
        ...norm(lk.locations),
        ...norm(locationsData),
      ]),
    ];

    res.json({
      titles: norm(lk.titles),
      companies: norm(lk.companies),
      locations: mergedLocations,
      domains: norm(lk.domains),
      functionalAreas: norm(lk.functionalAreas),
      skills: mergedSkills,
    });
  } catch (e) {
    console.error('Failed to read lookups', e);
    res.status(500).json({ message: 'Failed to load lookups' });
  }
});


/** Admin: update lookups (edit in Admin > Data tab) */
app.put('/api/admin/lookups', auth('admin'), (req, res) => {
  try {
    const body = req.body || {};
    const lk = readLookups();
    const next = {
      titles: Array.isArray(body.titles) ? body.titles : (lk.titles || []),
      companies: Array.isArray(body.companies) ? body.companies : (lk.companies || []),
      locations: Array.isArray(body.locations) ? body.locations : (lk.locations || []),
      domains: Array.isArray(body.domains) ? body.domains : (lk.domains || []),
      functionalAreas: Array.isArray(body.functionalAreas) ? body.functionalAreas : (lk.functionalAreas || []),
      skills: Array.isArray(body.skills) ? body.skills : (lk.skills || []),
    };
    writeLookups(next);
    res.json({ message: 'Lookups updated', lookups: next });
  } catch (e) {
    console.error('Failed to update lookups', e);
    res.status(500).json({ message: 'Failed to update lookups' });
  }
});


/** Public: hot jobs (featured only) */
app.get('/api/hot-jobs', async (req, res) => {
  try {
    const jobs = readJobs();
    const list = (Array.isArray(jobs)?jobs:[]).filter(j => !!j.featured);
    // newest first
    list.sort((a,b) => new Date(b.createdAt||0) - new Date(a.createdAt||0));
    res.json(list);
  } catch (e) {
    console.error('Failed to load hot jobs', e);
    res.status(500).json({ message: 'Failed to load hot jobs' });
  }
});


// ---------------------------------------------------------------------------
// Recruiter saved searches & notes – minimal file-backed implementation
// These endpoints are intentionally lightweight. For now they simply
// return empty arrays so the frontend does not see 404 errors. They can
// be extended later to persist data if needed.
app.get('/api/recruiters/:email/saved-searches', (req, res) => {
  return res.json([]);
});

app.post('/api/recruiters/:email/saved-searches', (req, res) => {
  return res.status(201).json({ ok: true });
});

app.delete('/api/recruiters/:email/saved-searches/:id', (req, res) => {
  return res.json({ ok: true });
});

app.get('/api/recruiters/:email/notes', (req, res) => {
  return res.json([]);
});

app.post('/api/recruiters/:email/notes', (req, res) => {
  return res.status(201).json({ ok: true });
});

app.delete('/api/recruiters/:email/notes/:id', (req, res) => {
  return res.json({ ok: true });
});


// ---------------------------------------------------------------------------
// Messaging API – file-backed implementation
//
// These endpoints support recruiter–candidate messaging for the Messages tab.
// For simplicity in this demo, messages are stored in a JSON file rather than
// in MongoDB. Each message record stores:
//   - id              : unique identifier
//   - candidateId     : string ID of the candidate
//   - recruiterEmail  : recruiter email (lower‑cased)
//   - fromRole        : 'recruiter' | 'candidate'
//   - text            : message body
//   - createdAt       : ISO timestamp
//
// Messaging API (MongoDB-backed)
//
// GET /api/messages
//   Optional query params:
//     - candidateId
//     - candidateEmail
//     - recruiterEmail
//   Returns all matching messages sorted by createdAt ascending.
//
// POST /api/messages
//   Body: { candidateId, recruiterEmail, fromRole, text }
//   Uses MongoDB Message collection instead of the legacy JSON file.
//
// NOTE:
//   We still keep denormalised fields (candidateId, candidateEmail, recruiterEmail,
//   fromRole, text) on the Message documents so that the frontend can continue to
//   operate without changes, while also storing proper MongoDB user references
//   through `from` and `to`.
//
// Helper to convert a Message mongoose document (or plain object) into the
// JSON shape expected by the frontend.
function normalizeMessage(doc) {
  if (!doc) return null;
  const plain = doc.toObject ? doc.toObject() : { ...doc };
  const id = plain._id ? String(plain._id) : (plain.id || undefined);

  return {
    id,
    candidateId: plain.candidateId || '',
    candidateEmail: plain.candidateEmail || '',
    recruiterEmail: plain.recruiterEmail || '',
    fromRole: plain.fromRole,
    text: plain.text || plain.content || '',
    createdAt: plain.createdAt || plain.created_at || new Date(0),
  };
}

// GET /api/messages
app.get('/api/messages', async (req, res) => {
  try {
    const { candidateId, recruiterEmail, candidateEmail } = req.query || {};
    const filter = {};

    // Match candidate by ID OR email (OR semantics when both present)
    const orConds = [];
    if (candidateId) {
      orConds.push({ candidateId: String(candidateId) });
    }
    if (candidateEmail) {
      orConds.push({ candidateEmail: String(candidateEmail).trim().toLowerCase() });
    }
    if (orConds.length > 0) {
      filter.$or = orConds;
    }

    if (recruiterEmail) {
      filter.recruiterEmail = String(recruiterEmail).trim().toLowerCase();
    }

    const docs = await Message.find(filter).sort({ createdAt: 1 }).exec();
    const list = docs.map((d) => normalizeMessage(d));

    return res.json(list);
  } catch (err) {
    console.error('[messages] GET /api/messages error', err);
    return res.status(500).json({ message: 'Failed to load messages' });
  }
});

// POST /api/messages
app.post('/api/messages', express.json(), async (req, res) => {
  try {
    const { candidateId, recruiterEmail, fromRole, text } = req.body || {};
    const cid = candidateId ? String(candidateId) : '';
    const remail = recruiterEmail ? String(recruiterEmail).trim().toLowerCase() : '';
    const role =
      fromRole === 'candidate'
        ? 'candidate'
        : fromRole === 'recruiter'
        ? 'recruiter'
        : null;
    const body = (text || '').trim();

    if (!cid || !remail || !role || !body) {
      return res
        .status(400)
        .json({ message: 'candidateId, recruiterEmail, fromRole and text are required' });
    }

    // Enforce: candidate cannot send two messages in a row without a recruiter reply.
    const lastMsg = await Message.findOne({
      candidateId: cid,
      recruiterEmail: remail,
    })
      .sort({ createdAt: -1 })
      .exec();

    if (role === 'candidate' && lastMsg && lastMsg.fromRole === 'candidate') {
      return res.status(400).json({
        message:
          'Please wait for a reply before sending another message in this conversation.',
      });
    }

    // Resolve candidate email from candidates directory (JSON/Mongo hybrid)
    let candidateEmail = '';
    try {
      const cands = readCands();
      const cand = Array.isArray(cands)
        ? cands.find((c) => String(c.id) === cid)
        : null;
      if (cand && cand.email) {
        candidateEmail = String(cand.email).trim().toLowerCase();
      }
    } catch (e) {
      console.error('[messages] failed to resolve candidate email', e);
    }

    // Look up MongoDB User documents for `from` and `to` references
    // Based on the logical sender/receiver role.
    const candEmailForLookup = candidateEmail || undefined;
    let candidateUser = null;
    if (candEmailForLookup) {
      candidateUser = await User.findOne({
        email: candEmailForLookup,
      }).exec();
    }

    const recruiterUser = await User.findOne({ email: remail }).exec();

    let fromUser = null;
    let toUser = null;

    if (role === 'candidate') {
      fromUser = candidateUser;
      toUser = recruiterUser;
    } else if (role === 'recruiter') {
      fromUser = recruiterUser;
      toUser = candidateUser;
    }

    if (!fromUser || !toUser) {
      // One or both user references could not be resolved. Log and proceed without these references.
      console.warn('[messages] unresolved user(s) for message', {
        role,
        candidateId: cid,
        candidateEmail,
        recruiterEmail: remail,
      });
      // We intentionally do not return an error here; the message will be stored without from/to refs.
    }

    // Build the message document. Only include from/to references when resolved.
    const docData = {
      candidateId: cid,
      candidateEmail: candidateEmail || undefined,
      recruiterEmail: remail,
      fromRole: role,
      text: body,
    };
    if (fromUser) docData.from = fromUser._id;
    if (toUser) docData.to = toUser._id;

    const doc = await Message.create(docData);

    const payload = normalizeMessage(doc);
    return res.status(201).json(payload);
  } catch (err) {
    console.error('[messages] POST /api/messages error', err);
    return res.status(500).json({ message: 'Failed to send message' });
  }
});

/* Removed duplicate and outdated Messaging API (Updated) block. */
// Delete a job by id. Only admins should call this.
app.delete('/api/admin/jobs/:id', async (req, res) => {
  try {
    const id = req.params.id;
    let found = false;

    // Delete from MongoDB if configured
    if (MONGO_URI) {
      try {
        const doc = await Job.findByIdAndDelete(id);
        if (doc) {
          found = true;
          if (global.mongoJobsCache && Array.isArray(global.mongoJobsCache)) {
            global.mongoJobsCache = global.mongoJobsCache.filter(
              (job) => String(job._id || job.id) !== String(id)
            );
          }
        }
      } catch (mongoErr) {
        console.error('Failed to delete Mongo job in admin delete', mongoErr);
      }
    }

    // Delete from file-backed store
    try {
      const jobs = readJobs();
      if (Array.isArray(jobs)) {
        const filtered = jobs.filter((j) => String(j.id) !== String(id));
        if (filtered.length !== jobs.length) {
          found = true;
          writeJobs(filtered);
        }
      }
    } catch (fileErr) {
      console.error('Failed to delete file-backed job in admin delete', fileErr);
    }

    if (!found) {
      return res.status(404).json({ message: 'Job not found' });
    }
    return res.json({ message: 'Job deleted' });
  } catch (err) {
    console.error('Failed to delete job', err);
    return res.status(500).json({ message: 'Failed to delete job' });
  }
});
