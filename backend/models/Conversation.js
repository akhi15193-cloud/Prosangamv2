import mongoose from 'mongoose';

/**
 * Conversation schema for messaging system.
 *
 * Each conversation holds an array of participants with email and role
 * information. Conversations also track the last message and last
 * activity timestamp for quick sorting in the UI. Additional metadata
 * can be stored on the conversation document as needed.
 */
const ParticipantSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: false },
    email: { type: String, lowercase: true, required: false, index: true },
    role: { type: String, required: false }, // candidate, recruiter, admin etc
    candidateId: { type: String, required: false }, // optional candidate profile ID
  },
  { _id: false },
);

const ConversationSchema = new mongoose.Schema(
  {
    participants: {
      type: [ParticipantSchema],
      required: true,
    },
    lastMessage: { type: String },
    lastAt: { type: Date },
    type: { type: String }, // candidate-candidate, recruiter-candidate, etc.
  },
  { timestamps: true },
);

// Index to allow efficient lookup of conversations by participant email
ConversationSchema.index(
  { 'participants.email': 1 },
  { name: 'participants_email_index' },
);

export default mongoose.model('Conversation', ConversationSchema);