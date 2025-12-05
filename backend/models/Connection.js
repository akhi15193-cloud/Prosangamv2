import mongoose from "mongoose";
const { Schema } = mongoose;

const ConnectionSchema = new Schema({
  fromId: { type: Schema.Types.ObjectId, required: true, ref: "User" },
  toId:   { type: Schema.Types.ObjectId, required: true, ref: "User" },
  note:   { type: String, default: "" },
  status: { type: String, enum: ["pending", "accepted", "rejected"], default: "pending" },
}, { timestamps: true });

ConnectionSchema.index({ fromId: 1, toId: 1 }, { unique: true });

export default mongoose.model("Connection", ConnectionSchema);
