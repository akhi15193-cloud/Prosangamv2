import mongoose from "mongoose";

const JobSchema = new mongoose.Schema({
  title: { type: String, required: true, index: true },
  company: { type: String, required: true, index: true },
  location: String,
  type: { type: String, enum: ["full-time","part-time","internship","contract"], default: "full-time" },
  salaryMin: Number,
  salaryMax: Number,
  skills: { type: [String], index: true },
  description: String,
  postedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  createdAt: { type: Date, default: Date.now }
  ,
  // Optional enhancements for advanced job listings. When a job is featured
  // (aka boosted), it will appear more prominently in search results. This
  // boolean flag mirrors the `featured` field submitted via the job posting
  // form. It defaults to false when undefined.
  featured: { type: Boolean, default: false },
  // Domain and functionalArea allow recruiters to specify business domain and
  // functional areas for more granular categorisation. These are optional.
  domain: { type: String },
  functionalArea: { type: String },
  // Optional experience string (e.g. "3-5 years"). For now we store as a
  // simple string rather than separate min/max values. Frontend range filters
  // parse this string.
  experience: { type: String }
  ,
  // Optional aboutCompany field to store a brief company description. This
  // allows job listings to include details about the organisation from the
  // recruiter’s profile. When undefined, the field is omitted from the
  // document. Clients should treat this as an optional field.
  aboutCompany: { type: String }

  ,
  // Store the email of the recruiter who posted the job. While postedBy
  // references a User document, ownerEmail captures the recruiter’s email
  // directly to make ownership checks easy without requiring a population.
  ownerEmail: { type: String, index: true }
  ,
  /**
   * Indicates whether this job has been approved by an administrator.
   * When a job is first created it is marked as unapproved (false) so
   * that it will not be visible on the public jobs listing until an admin
   * reviews and approves it. Existing jobs created before the approval
   * workflow was introduced will have this field unset (undefined). For
   * backwards compatibility, an undefined value should be treated as
   * approved by the public job listings.
   */
  approved: { type: Boolean, default: false },
  // Whether this job is active/visible in public listings. When undefined
  // it should be treated as active for backwards compatibility.
  isActive: { type: Boolean, default: true }
});

JobSchema.index({ title: "text", company: "text", description: "text", skills: "text" });

export default mongoose.model("Job", JobSchema);
