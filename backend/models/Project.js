import mongoose from "mongoose";

// Project schema
// Represents a project completed by a candidate. Each project is linked to
// a user (candidate) via `candidate` and contains a title, description,
// optional tags for categorisation and an optional map of external links.
const ProjectSchema = new mongoose.Schema(
  {
    candidate: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    title: { type: String, required: true },
    description: { type: String },
    tags: { type: [String], default: [] },
    links: { type: Map, of: String },
    createdAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

export default mongoose.model("Project", ProjectSchema);