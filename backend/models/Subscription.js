import mongoose from "mongoose";

// Subscription schema
// Stores subscription records for recruiters and candidates. Each subscription
// includes a custom id (e.g. "sub-uuid"), the subscriber's email, plan name,
// price, a list of purchased features, start and end dates, and a status.
// Additional fields can be added without breaking existing records. Dates
// should be stored as ISO strings when created, but are defined as Date
// types here for convenience when querying ranges.

const SubscriptionSchema = new mongoose.Schema(
  {
    // Custom human‑friendly ID (e.g. "sub-<uuid>"). Use this when
    // addressing subscriptions via the REST API instead of the Mongo _id.
    id: { type: String, required: true, unique: true, index: true },
    email: { type: String, required: true, index: true },
    plan: { type: String, required: true },
    price: { type: Number, default: 0 },
    features: { type: [String], default: [] },
    startDate: { type: Date, required: true },
    endDate: { type: Date, required: true },
    status: { type: String, default: 'active' },
  },
  { timestamps: true },
);

export default mongoose.model('Subscription', SubscriptionSchema);