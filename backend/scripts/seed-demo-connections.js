
// Seed demo users and connections for the Connections page
// Usage: node scripts/seed-demo-connections.js

import mongoose from "mongoose";
import dotenv from "dotenv";
import User from "../models/User.js";
import Connection from "../models/Connection.js";

dotenv.config();

const MONGO_URI = process.env.MONGO_URI || process.env.MONGODB_URI || process.env.DATABASE_URL || "";

if (!MONGO_URI) {
  console.error("❌ No Mongo URI found in env (MONGO_URI / MONGODB_URI / DATABASE_URL). Aborting.");
  process.exit(1);
}

async function ensureUser({ name, email, role = "candidate" }) {
  let u = await User.findOne({ email: new RegExp(`^${email}$`, "i") });
  if (!u) {
    u = await User.create({
      name,
      passwordHash: "$2a$10$demoHashString1234567890123456789012345678901234567890",
      email,
      role,
      // minimal candidate details used by UI
      location: "Remote",
      headline: role === "recruiter" ? "Recruiter" : "Software Developer",
    });
    console.log(`👤 Created user: ${email}`);
  } else {
    console.log(`✔️  User exists: ${email}`);
  }
  return u;
}

async function ensureConnection(fromId, toId, status = "pending", note = "") {
  const existing = await Connection.findOne({ fromId, toId });
  if (existing) {
    if (existing.status !== status) {
      existing.status = status;
      await existing.save();
      console.log(`🔁 Updated connection ${existing._id} → ${status}`);
    } else {
      console.log(`✔️  Connection already present (${status})`);
    }
    return existing;
  }
  const c = await Connection.create({ fromId, toId, status, note });
  console.log(`🔗 Created connection ${c._id} (${status})`);
  return c;
}

async function run() {
  await mongoose.connect(MONGO_URI);
  console.log("✅ Connected to Mongo");

  // Demo users
  const meenakshi = await ensureUser({ name: "Meenakshi Rawat", email: "miniakhi@gmail.com", role: "candidate" });
  const akhilesh = await ensureUser({ name: "Akhilesh Singh Rawat", email: "akhilesh@example.com", role: "recruiter" });
  const demoUser  = await ensureUser({ name: "Demo Candidate", email: "candidate.demo@example.com", role: "candidate" });

  // pendingSent: Meenakshi → Akhilesh (pending)
  await ensureConnection(meenakshi._id, akhilesh._id, "pending", "Let’s connect!");

  // pendingReceived: DemoUser → Meenakshi (pending — so appears under Requests to You)
  await ensureConnection(demoUser._id, meenakshi._id, "pending", "Hi!");

  // accepted: Akhilesh ↔ DemoUser
  await ensureConnection(akhilesh._id, demoUser._id, "accepted");

  console.log("🎉 Seeded demo connections successfully.");
  await mongoose.disconnect();
  process.exit(0);
}

run().catch(async (e) => {
  console.error("❌ Seed error:", e);
  try { await mongoose.disconnect(); } catch {}
  process.exit(1);
});
