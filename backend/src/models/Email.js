import mongoose from "mongoose";

const emailSchema = new mongoose.Schema(
  {
    to: String,
    subject: String,
    body: String, // HTML
    status: { type: String, enum: ["queued", "sent", "captured", "failed"], default: "captured" },
    provider: String, // smtp | outbox
    error: String,
  },
  { timestamps: true }
);

const Email = mongoose.models.Email || mongoose.model("Email", emailSchema);
export default Email;
