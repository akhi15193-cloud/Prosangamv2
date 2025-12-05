import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import dotenv from "dotenv";
import mongoose from "mongoose";
import User from "../models/User.js";
import Job from "../models/Job.js";

dotenv.config();
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const dataDir = path.join(__dirname, "..", "data");
const USERS_JSON = path.join(dataDir, "users.json");
const JOBS_JSON  = path.join(dataDir, "jobs.json");

async function run() {
  try {
    const uri = process.env.MONGODB_URI || process.env.MONGO_URI;
    if (!uri) {
      console.error("[migrate] Missing MONGODB_URI in .env");
      process.exit(1);
    }
    await mongoose.connect(uri, { dbName: "prosangam" });
    console.log("[migrate] DB connected");

    if (fs.existsSync(USERS_JSON)) {
      const users = JSON.parse(fs.readFileSync(USERS_JSON, "utf-8") || "[]");
      const docs = users.map(u => ({
        name: u.name || "User",
        email: (u.email || "").toLowerCase(),
        passwordHash: u.passwordHash || u.hashedPassword || "",
        role: u.role || "candidate",
        avatarUrl: u.avatarUrl,
        company: u.company
      })).filter(d => d.email && d.passwordHash);

      if (docs.length) {
        await User.bulkWrite(docs.map(d => ({
          updateOne: { filter: { email: d.email }, update: { $set: d }, upsert: true }
        })));
        console.log(`[migrate] users upserted: ${docs.length}`);
      } else {
        console.log("[migrate] no valid users to import");
      }
    } else {
      console.log("[migrate] users.json not found (skipping)");
    }

    if (fs.existsSync(JOBS_JSON)) {
      const jobs = JSON.parse(fs.readFileSync(JOBS_JSON, "utf-8") || "[]");
      const jdocs = jobs.map(j => ({
        title: j.title, company: j.company, location: j.location,
        type: j.type || "full-time",
        salaryMin: j.salaryMin ?? j.salary?.min,
        salaryMax: j.salaryMax ?? j.salary?.max,
        skills: Array.isArray(j.skills) ? j.skills : (j.skills ? String(j.skills).split(",").map(s=>s.trim()) : []),
        description: j.description
      })).filter(d => d.title && d.company);

      if (jdocs.length) {
        await Job.insertMany(jdocs, { ordered: false });
        console.log(`[migrate] jobs inserted: ${jdocs.length}`);
      } else {
        console.log("[migrate] no valid jobs to import");
      }
    } else {
      console.log("[migrate] jobs.json not found (skipping)");
    }

    console.log("[migrate] done");
    await mongoose.disconnect();
    process.exit(0);
  } catch (e) {
    console.error("[migrate] error:", e);
    process.exit(1);
  }
}

run();
