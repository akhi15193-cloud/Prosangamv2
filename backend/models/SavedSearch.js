import mongoose from "mongoose";

// SavedSearch schema
// Represents a saved search created by a recruiter. Each document links
// back to the recruiter via `recruiter` and stores a name, query and
// timestamp. Saved searches are often stored inside the Recruiter document
// but this separate model allows more flexibility and efficient querying.
const SavedSearchSchema = new mongoose.Schema(
  {
    recruiter: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    name: { type: String, required: true },
    query: { type: String, required: true },
    createdAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

export default mongoose.model("SavedSearch", SavedSearchSchema);