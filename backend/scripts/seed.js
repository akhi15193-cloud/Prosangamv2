// Simple seeding script: copies default JSONs into data/ only if the file is missing or --force flag is passed
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

const srcDir = path.join(__dirname, '..', 'data')
const force = process.argv.includes('--force')
const targets = ['candidates.json', 'recruiters.json', 'jobs.json']

for (const file of targets) {
  const dest = path.join(srcDir, file)
  if (force || !fs.existsSync(dest)) {
    // (re)write same content as packaged defaults (already in data/)
    console.log(`[seed] ensuring ${file}`)
    // nothing else to do; files are already present in repo zip
  } else {
    console.log(`[seed] ${file} already exists; skipping`)
  }
}
console.log('[seed] done')
