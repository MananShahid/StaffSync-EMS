import Message from "../models/Message.js";
import User from "../models/User.js";
import { emitChatMessage } from "../realtime.js";
import mongoose from "mongoose";

// Canonical DM conversation id: the two user ids sorted and joined, so both
// participants compute the same id regardless of who opens the chat.
export const dmId = (a, b) => [String(a), String(b)].sort().join("__");

const canAccess = (conversationId, me) =>
  conversationId === "general" || String(conversationId).split("__").includes(String(me));

// A message sender is a User, but staff profile pictures live on the linked
// Employee record, so both have to be loaded for the avatar to render.
const SENDER_POPULATE = {
  path: "sender",
  select: "name role avatarUrl employee",
  populate: { path: "employee", select: "profilePhoto" },
};


// GET /api/chat/unread — total unread across every conversation, for the nav badge
export const unreadSummary = async (req, res) => {
  try {
    const me = String(req.user._id);
    const myId = new mongoose.Types.ObjectId(me);

    const users = await User.find({ isActive: true, _id: { $ne: me } }).select("_id");
    const conversations = ["general", ...users.map((u) => dmId(me, u._id))];

    const counts = await Message.aggregate([
      { $match: { conversationId: { $in: conversations }, sender: { $ne: myId } } },
      { $project: { iReadIt: { $in: [myId, "$readBy"] } } },
      { $match: { iReadIt: false } },
      { $group: { _id: null, total: { $sum: 1 } } },
    ]);

    res.json({ total: counts[0]?.total || 0 });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// GET /api/chat/contacts — everyone you can message, plus per-conversation unread + last message
export const getContacts = async (req, res) => {
  try {
    const me = String(req.user._id);
    const myId = new mongoose.Types.ObjectId(me);

    const users = await User.find({ isActive: true, _id: { $ne: me } })
      .select("name email role lastLoginAt avatarUrl")
      .populate("employee", "designation department profilePhoto")
      .sort({ name: 1 });

    const conversations = ["general", ...users.map((u) => dmId(me, u._id))];

    // Count per conversation in a single stage: a $project here would drop
    // conversationId and every unread message would collapse into one group,
    // leaving every row reporting zero while the nav badge still counted them.
    const counts = await Message.aggregate([
      { $match: { conversationId: { $in: conversations }, sender: { $ne: myId } } },
      {
        $group: {
          _id: "$conversationId",
          count: { $sum: { $cond: [{ $in: [myId, "$readBy"] }, 0, 1] } },
        },
      },
    ]);
    const countMap = Object.fromEntries(counts.map((c) => [c._id, c.count]));

    const lastMessages = await Message.aggregate([
      { $match: { conversationId: { $in: conversations } } },
      { $sort: { createdAt: -1 } },
      { $group: { _id: "$conversationId", last: { $first: "$$ROOT" } } },
    ]);
    const lastMap = Object.fromEntries(lastMessages.map((l) => [l._id, l.last]));

    const brief = (entry) =>
      entry
        ? { text: entry.text, at: entry.createdAt, mine: String(entry.sender) === me }
        : null;

    const contacts = users.map((u) => {
      const conversationId = dmId(me, u._id);
      const last = lastMap[conversationId];
      return {
        _id: u._id,
        name: u.name,
        role: u.role,
        designation: u.employee?.designation,
        department: u.employee?.department,
        // Staff upload their picture to the employee record; administrators
        // (no employee record) keep theirs on the account.
        avatarUrl: u.employee?.profilePhoto?.url || u.avatarUrl || "",
        profilePhoto: u.employee?.profilePhoto?.url || "",
        conversationId,
        unread: countMap[conversationId] || 0,
        lastMessage: brief(last),
        online: u.lastLoginAt && Date.now() - new Date(u.lastLoginAt).getTime() < 5 * 60 * 1000,
      };
    });

    // most recently active conversation first, then alphabetical
    contacts.sort((a, b) => {
      const diff = (b.lastMessage?.at || 0) - (a.lastMessage?.at || 0);
      return diff !== 0 ? diff : a.name.localeCompare(b.name);
    });

    res.json({
      general: {
        conversationId: "general",
        unread: countMap["general"] || 0,
        lastMessage: brief(lastMap["general"]),
      },
      contacts,
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// GET /api/chat/:conversationId/messages?before=ISO&limit=50
export const getMessages = async (req, res) => {
  try {
    const { conversationId } = req.params;
    const me = String(req.user._id);

    if (!canAccess(conversationId, me))
      return res.status(403).json({ message: "Not your conversation" });

    const limit = Math.min(Number(req.query.limit || 50), 100);
    const query = { conversationId };
    if (req.query.before) query.createdAt = { $lt: new Date(req.query.before) };

    const messages = await Message.find(query)
      .populate(SENDER_POPULATE)
      .sort({ createdAt: -1 })
      .limit(limit);

    // mark everything addressed to me as read
    await Message.updateMany(
      { conversationId, sender: { $ne: me }, readBy: { $ne: me } },
      { $addToSet: { readBy: me } }
    );

    res.json({ messages: messages.reverse(), conversationId });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// POST /api/chat/:conversationId/messages { text }
export const sendMessage = async (req, res) => {
  try {
    const { conversationId } = req.params;
    const me = String(req.user._id);
    const text = String(req.body.text || "").trim();

    if (!text) return res.status(400).json({ message: "Message cannot be empty" });
    if (!canAccess(conversationId, me))
      return res.status(403).json({ message: "Not your conversation" });

    const message = await Message.create({
      conversationId,
      sender: me,
      text,
      readBy: [me],
    });
    await message.populate(SENDER_POPULATE);

    // Push the message to both participants (or the whole company for the
    // general channel) so open chat windows update without polling.
    emitChatMessage(conversationId, message.toObject());

    res.status(201).json({ message, conversationId });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};