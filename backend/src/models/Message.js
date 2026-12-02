import mongoose from "mongoose";

const messageSchema = new mongoose.Schema(
  {
    // "general" for the shared channel, otherwise a canonical DM id of the two
    // sorted user ids joined by "__" (see dmId() in the chat controller).
    conversationId: { type: String, required: true, index: true },
    sender: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    text: { type: String, required: true, trim: true, maxlength: 2000 },
    readBy: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
  },
  { timestamps: true }
);

messageSchema.index({ conversationId: 1, createdAt: -1 });

const Message = mongoose.models.Message || mongoose.model("Message", messageSchema);
export default Message;