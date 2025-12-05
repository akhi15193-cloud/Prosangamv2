import mongoose from "mongoose";

// Application schema
//
// In the original implementation, job applications were stored in a flat JSON
// file under `data/applications.json` with simple string fields: `jobId`,
// `candidateId`, `candidateEmail`, `status` and timestamps. When running
// without MongoDB the JSON fallback continues to be used. When a MongoDB
// connection is available this Mongoose schema is used instead. It mirrors
// the structure of the JSON records to avoid breaking existing code that
// expects string-based identifiers rather than ObjectId references.
//
// `jobId` and `candidateId` are stored as strings rather than ObjectId
// references because jobs and candidates may still be loaded from the JSON
// fallback files. The `candidateEmail` field is optional and persisted to
// make it easy to display the applicant's email without performing an
// additional lookup. A simple status enum is provided to track the
// progress of the application through the hiring pipeline. The `appliedAt`
// timestamp records when the application was submitted.

const ApplicationSchema = new mongoose.Schema(
  {
    // The ID of the job this application relates to. Stored as a string for
    // compatibility with the JSON fallback implementation.
    jobId: { type: String, required: true, index: true },
    // The ID of the candidate who applied. Stored as a string for
    // compatibility with the JSON fallback implementation.
    candidateId: { type: String, required: true, index: true },
    // Optionally store the applicant's email to simplify lookup in lists.
    candidateEmail: { type: String },
    // Application status. Use the same set of values as the JSON fallback.
    status: {
      type: String,
      enum: ["Applied", "Shortlisted", "Rejected", "Selected"],
      default: "Applied",
    },
    // When the application was submitted. Defaults to now.
    appliedAt: { type: Date, default: Date.now },
    createdAt: { type: Date, default: Date.now },
    updatedAt: { type: Date },
  },
  { timestamps: true }
);

export default mongoose.model("Application", ApplicationSchema);