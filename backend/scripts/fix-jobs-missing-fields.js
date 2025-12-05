import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const JOBS_PATH = path.join(__dirname, '..', 'data', 'jobs.json');

function readJobs() {
  if (!fs.existsSync(JOBS_PATH)) fs.writeFileSync(JOBS_PATH, '[]');
  try { return JSON.parse(fs.readFileSync(JOBS_PATH, 'utf8') || '[]'); } catch { return []; }
}
function writeJobs(jobs) {
  fs.writeFileSync(JOBS_PATH, JSON.stringify(jobs, null, 2));
}

const jobs = readJobs();
const before = jobs.length;

// Drop or fix invalid jobs
const cleaned = jobs.filter(j => {
  const title = String(j.title || '').trim();
  const company = String(j.company || '').trim();
  // drop if missing title or company
  return title && company;
});

writeJobs(cleaned);
console.log(`[fix-jobs] Cleaned jobs: before=${before}, after=${cleaned.length}`);
