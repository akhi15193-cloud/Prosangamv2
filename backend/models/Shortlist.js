import mongoose from "mongoose";

// Shortlist schema (hybrid / Mongo-only store for recruiter shortlists).
// We use simple string identifiers for recruiterEmail and candidateId so the
// existing JSON candidate data and frontend expectations continue to work.
// Each document represents a single candidate shortlisted by a recruiter for
// an optional job context.
const ShortlistSchema = new mongoose.Schema(
  {
    recruiterEmail: { type: String, required: true, index: true },
    candidateId: { type: String, required: true, index: true },
    candidateName: { type: String, default: "" },
    candidateEmail: { type: String, default: "" },
    candidateLocation: { type: String, default: "" },
    candidateHeadline: { type: String, default: "" },
    jobId: { type: String, default: null },
    jobTitle: { type: String, default: "" },
    jobCompany: { type: String, default: "" },
    status: {
      type: String,
      enum: ["new", "contacted", "interviewing", "offered", "hired", "rejected"],
      default: "new",
    },
  },
  { timestamps: true }
);

export default mongoose.model("Shortlist", ShortlistSchema);
