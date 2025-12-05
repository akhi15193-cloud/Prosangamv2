import dotenv from "dotenv";
import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import User from "../models/User.js";
import Job from "../models/Job.js";
// Import additional models
import Application from "../models/Application.js";
import Message from "../models/Message.js";
import Project from "../models/Project.js";
import Connection from "../models/Connection.js";
import Recruiter from "../models/Recruiter.js";
import SavedSearch from "../models/SavedSearch.js";
import Shortlist from "../models/Shortlist.js";
import Note from "../models/Note.js";

dotenv.config();

async function seed() {
  const uri = process.env.MONGODB_URI || process.env.MONGO_URI || "";
  if (!uri) {
    console.error("[seed-demo] MONGODB_URI not set in .env");
    process.exit(1);
  }
  await mongoose.connect(uri, { dbName: "prosangam" });
  console.log("[seed-demo] Connected to DB");
  try {
    // Upsert recruiter user
    // Create or update recruiter user with consistent credentials. If user exists, update the password.
    const recruiterEmail = 'recruiter@test.com';
    let recruiterUser = await User.findOne({ email: recruiterEmail });
    const recruiterPasswordHash = await bcrypt.hash('Recruiter@123', 10);
    if (!recruiterUser) {
      recruiterUser = await User.create({
        name: 'Recruiter Demo',
        email: recruiterEmail,
        passwordHash: recruiterPasswordHash,
        role: 'recruiter',
      });
      console.log('[seed-demo] Created recruiter user');
    } else {
      recruiterUser.passwordHash = recruiterPasswordHash;
      await recruiterUser.save();
      
    // Insert demo candidates directly into 'candidates' collection
    await mongoose.connection.db.collection("candidates").insertMany([
      {
        name: "Arjun Mehta",
        email: "arjun@example.com",
        location: "Bengaluru",
        createdAt: new Date()
      },
      {
        name: "Aarti Sharma",
        email: "aarti@example.com",
        location: "Delhi NCR",
        createdAt: new Date()
      }
    ]);
    console.log("[seed-demo] Inserted demo candidates");
console.log('[seed-demo] Updated recruiter user password');
    }

    // Upsert admin user
    // The admin account is used to access the admin dashboard. If it doesn't exist yet, it will be
    // created with the default credentials admin@test.com / Admin@123. Feel free to change these
    // values before running the seed script for your own deployment.
    const adminEmail = 'admin@prosangam.com';
    let adminUser = await User.findOne({ email: adminEmail });
    const adminPasswordHash = await bcrypt.hash('Admin@123', 10);
    if (!adminUser) {
      adminUser = await User.create({
        name: 'Admin',
        email: adminEmail,
        passwordHash: adminPasswordHash,
        role: 'admin',
      });
      console.log('[seed-demo] Created admin user');
    } else {
      adminUser.passwordHash = adminPasswordHash;
      await adminUser.save();
      console.log('[seed-demo] Updated admin user password');
    }
    // Upsert candidate user
    const candidateEmail = 'candidate@test.com';
    let candidateUser = await User.findOne({ email: candidateEmail });
    const candidatePasswordHash = await bcrypt.hash('Candidate@123', 10);
    if (!candidateUser) {
      candidateUser = await User.create({
        name: 'Candidate Demo',
        email: candidateEmail,
        passwordHash: candidatePasswordHash,
        role: 'candidate',
      });
      console.log('[seed-demo] Created candidate user');
    } else {
      candidateUser.passwordHash = candidatePasswordHash;
      await candidateUser.save();
      console.log('[seed-demo] Updated candidate user password');
    }
    // Upsert a recruiter profile
    let recruiterProfile = await Recruiter.findOne({ userId: recruiterUser._id });
    if (!recruiterProfile) {
      recruiterProfile = await Recruiter.create({
        userId: recruiterUser._id,
        company: "Prosangam",
        location: "Noida",
        phone: "0000000000",
        summary: "Demo recruiter at Prosangam",
      });
      console.log("[seed-demo] Created recruiter profile");
    }
    // Insert demo jobs if none exist
    const existingJobs = await Job.find({ postedBy: recruiterUser._id });
    if (existingJobs.length === 0) {
      const sampleJobs = [
        {
          title: "Full Stack Developer",
          company: "Prosangam",
          location: "Remote",
          type: "full-time",
          skills: ["node", "react", "mongodb"],
          description: "Work on backend and frontend features",
          postedBy: recruiterUser._id,
        },
        {
          title: "Frontend Engineer",
          company: "Prosangam",
          location: "Noida",
          type: "full-time",
          skills: ["react", "vite", "redux"],
          description: "Build modern UIs with React",
          postedBy: recruiterUser._id,
        },
      ];
      await Job.insertMany(sampleJobs);
      console.log("[seed-demo] Inserted sample jobs");
    }
    // Insert application linking candidate to first job
    const job = await Job.findOne({ postedBy: recruiterUser._id });
    if (job) {
      const existingApp = await Application.findOne({ job: job._id, candidate: candidateUser._id });
      if (!existingApp) {
        await Application.create({ job: job._id, candidate: candidateUser._id, status: "applied" });
        console.log("[seed-demo] Created sample application");
      }
    }
    // Insert a demo project for candidate
    const existingProj = await Project.findOne({ candidate: candidateUser._id });
    if (!existingProj) {
      await Project.create({
        candidate: candidateUser._id,
        title: "Demo Portfolio",
        description: "A sample project to showcase skills",
        tags: ["demo", "portfolio"],
        links: { github: "https://github.com/demo/portfolio" },
      });
      console.log("[seed-demo] Added sample project");
    }
    // Insert a demo message between recruiter and candidate
    const existingMsg = await Message.findOne({ from: recruiterUser._id, to: candidateUser._id });
    if (!existingMsg) {
      await Message.create({
        from: recruiterUser._id,
        to: candidateUser._id,
        // We keep the conversation fields for consistency with the runtime API.
        // For the demo seed we at least attach the recruiter and candidate emails.
        candidateEmail,
        recruiterEmail,
        fromRole: 'recruiter',
        text: "Welcome to Prosangam! Let's connect.",
      });
      console.log("[seed-demo] Added sample message");
    }
    // Insert a demo connection (accepted)
    const existingConn = await Connection.findOne({ from: recruiterUser._id, to: candidateUser._id });
    if (!existingConn) {
      await Connection.create({
        from: recruiterUser._id,
        to: candidateUser._id,
        status: "accepted",
      });
      console.log("[seed-demo] Added sample connection");
    }
    // Insert saved search
    const existingSaved = await SavedSearch.findOne({ recruiter: recruiterUser._id });
    if (!existingSaved) {
      await SavedSearch.create({ recruiter: recruiterUser._id, name: "React Devs", query: "skills:react" });
      console.log("[seed-demo] Added sample saved search");
    }
    // Insert shortlist entry
    const existingShortlist = await Shortlist.findOne({ recruiter: recruiterUser._id, candidate: candidateUser._id });
    if (!existingShortlist) {
      await Shortlist.create({ recruiter: recruiterUser._id, candidate: candidateUser._id, job: job?._id });
      console.log("[seed-demo] Added sample shortlist");
    }
    // Insert note
    const existingNote = await Note.findOne({ recruiter: recruiterUser._id, candidate: candidateUser._id });
    if (!existingNote) {
      await Note.create({
        recruiter: recruiterUser._id,
        candidate: candidateUser._id,
        job: job?._id,
        text: "Strong candidate with full-stack expertise.",
      });
      console.log("[seed-demo] Added sample note");
    }
    console.log("[seed-demo] Seeding complete");
  } catch (e) {
    console.error("[seed-demo] Error seeding", e);
  } finally {
    await mongoose.disconnect();
    process.exit(0);
  }
}

seed();