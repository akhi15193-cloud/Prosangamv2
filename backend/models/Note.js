import mongoose from "mongoose";

// Note schema
// Stores a note made by a recruiter about a candidate (and optionally about
// a specific job). Notes can help recruiters remember details about
// candidates during the hiring process. Each note records the recruiter
// creating the note, the candidate the note pertains to, optional job
// context, the note text and a timestamp.
const NoteSchema = new mongoose.Schema(
  {
    recruiter: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    candidate: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    job: { type: mongoose.Schema.Types.ObjectId, ref: "Job", index: true },
    text: { type: String, required: true },
    createdAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

export default mongoose.model("Note", NoteSchema);