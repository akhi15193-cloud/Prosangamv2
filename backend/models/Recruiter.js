import mongoose from "mongoose";

// Recruiter schema
// Stores additional information about a recruiter beyond what is stored
// in the User model. Each recruiter document references a User via
// `userId` and may include a company, location, contact details and other
// profile information. It also stores arrays for shortlists, saved
// searches and search history entries.
const RecruiterSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, unique: true },
    company: { type: String },
    location: { type: String },
    phone: { type: String },
    summary: { type: String },
    website: { type: String },
    linkedin: { type: String },
    shortlists: [
      {
        candidate: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
        job: { type: mongoose.Schema.Types.ObjectId, ref: "Job" },
        createdAt: { type: Date, default: Date.now },
      },
    ],
    savedSearches: [
      {
        name: { type: String },
        query: { type: String },
        at: { type: Date, default: Date.now },
      },
    ],
    searchHistory: [
      {
        query: { type: String },
        at: { type: Date, default: Date.now },
      },
    ],
    createdAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

export default mongoose.model("Recruiter", RecruiterSchema);