import mongoose from "mongoose";

// Message schema (MongoDB-based)
//
// This schema powers the messaging feature between recruiters and candidates.
// Each document represents a single message and also stores lightweight
// denormalised fields that make it easy to query by candidate / recruiter
// without additional joins.
const MessageSchema = new mongoose.Schema(
  {
    // Link back to the Conversation this message belongs to. New messages should
    // always specify a conversationId. Older messages may omit this field.
    conversationId: { type: mongoose.Schema.Types.ObjectId, ref: 'Conversation', required: false, index: true },

    // MongoDB user references. These are helpful to fetch display names but are
    // not strictly required because we also store denormalised email/role info.
    from: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: false, index: true },
    to:   { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: false, index: true },

    // Denormalised identifiers for backwards compatibility and easy queries.
    candidateId:    { type: String, required: false, index: true },
    candidateEmail: { type: String, lowercase: true, required: false, index: true },
    recruiterEmail: { type: String, lowercase: true, required: false, index: true },

    // Who sent the message from the app's point of view
    fromRole: {
      type: String,
      enum: ['candidate', 'recruiter'],
      required: true,
      index: true,
    },

    // Text body of the message
    text: { type: String, required: true },

    // Optional legacy field (kept for backwards compatibility with any
    // previously seeded data that used `content` instead of `text`).
    content: { type: String },
  },
  { timestamps: true },
);

export default mongoose.model('Message', MessageSchema);
