import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const router = express.Router();

/*
 * Lookup routes for public dropdowns.
 *
 * Historically these endpoints returned simple arrays of strings, which caused
 * conflicts with the more complete "skills" API defined in server.js.  To
 * avoid returning inconsistent shapes, we now read from the same JSON files
 * used by the main API and return the full objects.  When the files are
 * missing or malformed, sensible defaults are provided.  This ensures that
 * the frontend always receives an object with `tech` and `nonTech` arrays
 * for skills, and a `locations` array for locations.  Other lookups
 * (domains and functional-areas) continue to return simple arrays as
 * they are not managed via JSON files at present.
 */

// Resolve the data directory relative to this file.  When the backend is
// executed from a different working directory (e.g. via pm2 or systemd),
// using __dirname ensures that the skills.json file is found correctly.
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(__dirname, '..', 'data');

/**
 * Read the skills JSON from disk.  Returns an object with tech and nonTech
 * arrays.  On error, returns empty arrays.
 */
function readSkillsFile() {
  try {
    const filePath = path.join(DATA_DIR, 'skills.json');
    const raw = fs.readFileSync(filePath, 'utf-8');
    const parsed = JSON.parse(raw);
    const tech = Array.isArray(parsed.tech) ? parsed.tech : [];
    const nonTech = Array.isArray(parsed.nonTech) ? parsed.nonTech : [];
    return { tech, nonTech };
  } catch {
    return { tech: [], nonTech: [] };
  }
}

/**
 * Read the locations JSON from disk.  Returns an array of strings.  On
 * error, returns an empty array.  If a locations.json file does not exist,
 * fall back to a default list.
 */
function readLocationsFile() {
  try {
    const filePath = path.join(DATA_DIR, 'locations.json');
    if (!fs.existsSync(filePath)) {
      return ['Bengaluru', 'Delhi NCR', 'Hyderabad', 'Pune', 'Mumbai', 'Chennai', 'Remote'];
    }
    const raw = fs.readFileSync(filePath, 'utf-8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

// GET /api/skills
router.get('/skills', (req, res) => {
  const { tech, nonTech } = readSkillsFile();
  const all = [...tech, ...nonTech];
  res.json({ tech, nonTech, all });
});

// GET /api/locations
router.get('/locations', (req, res) => {
  const locations = readLocationsFile();
  res.json({ locations });
});

// GET /api/domains
router.get('/domains', (req, res) => {
  res.json(['EdTech', 'FinTech', 'Healthcare', 'E-commerce']);
});

// GET /api/functional-areas
router.get('/functional-areas', (req, res) => {
  res.json(['Engineering', 'Sales', 'Marketing', 'Product']);
});

export default router;