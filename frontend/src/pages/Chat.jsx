import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { MessageSquare, Send, Users, Search } from "lucide-react";
import api from "../lib/api.js";
import { toastError } from "../lib/helpers.js";
import { getSocket } from "../lib/socket.js";
import { useData } from "../context/DataContext.jsx";
import { useAuth } from "../context/AuthContext.jsx";
import { Spinner, EmptyState } from "../components/ui.jsx";

// Messages are pushed over Socket.io; this slow interval only reconciles the
// list and thread after a dropped connection.
const POLL_MS = 30000;

const initials = (name = "") =>
  name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase();

// Staff pictures live on the employee record; administrator pictures on the
// account itself. Fall back to initials when neither is set.
const photoOf = (person) => person?.employee?.profilePhoto?.url || person?.avatarUrl || "";

const clockOf = (iso) =>
  new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

const GENERAL = {
  conversationId: "general",
  title: "General",
  subtitle: "Company-wide channel",
};

// Admin accounts have no employee record, so they need a role fallback instead
// of an empty designation. Other contacts keep their job title/department.
const ROLE_LABELS = { admin: "Administrator", hr: "HR", manager: "Manager", employee: "Employee" };
const personSubtitle = (person) =>
  [person.designation, person.department].filter(Boolean).join(" · ") ||
  ROLE_LABELS[person.role] ||
  "Role not set";

// Priority order for the chat contact list.
const ROLE_GROUPS = [
  { role: "admin", label: "Admin" },
  { role: "hr", label: "HR" },
  { role: "manager", label: "Manager" },
  { role: "employee", label: "Employees" },
];

// Staff working in the HR department belong in the HR section even when their
// account role is "employee". Admin/manager role groups stay role-based.
const contactGroup = (person) => {
  if (person.role !== "employee") return person.role;
  const department = String(person.department || "").trim().toLowerCase();
  return department === "hr" || department === "human resources" ? "hr" : "employee";
};

export default function Chat() {
  const { user } = useAuth();
  const { toast, refreshChatUnread } = useData();

  const [contacts, setContacts] = useState({ general: null, contacts: [] });
  const [active, setActive] = useState(null); // { conversationId, title, subtitle }
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [threadLoading, setThreadLoading] = useState(false);
  const [query, setQuery] = useState("");
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);

  const endRef = useRef(null);
  const convRef = useRef(null);
  convRef.current = active?.conversationId;

  // The conversation list carries the per-conversation unread counts AND the
  // last message, so it has to stay in step with the nav badge — otherwise a
  // message that arrives while this page is open lights up "Chat" with no way
  // to tell which conversation (or which person) it came from.
  const loadContacts = useCallback(async () => {
    try {
      const data = await api.get("/api/chat/contacts");
      setContacts(data);
      return data;
    } catch (e) {
      toastError(toast, e);
      return null;
    }
  }, [toast]);

  useEffect(() => {
    let alive = true;
    (async () => {
      await loadContacts();
      if (!alive) return;
      setActive((prev) => prev || GENERAL);
      setLoading(false);
    })();

    const id = setInterval(() => {
      // Hidden tabs do not need live chat updates; polling resumes on return.
      if (alive && document.visibilityState === "visible") loadContacts();
    }, POLL_MS);
    return () => { alive = false; clearInterval(id); };
  }, [loadContacts]);

  // Instant delivery for the open thread. The shared socket is already
  // connected by DataContext for a signed-in user.
  useEffect(() => {
    const socket = getSocket();
    const onMessage = async ({ conversationId, message }) => {
      if (!message) return;
      if (String(conversationId) === String(convRef.current)) {
        setMessages((prev) =>
          prev.some((m) => m._id === message._id) ? prev : [...prev, message]
        );
        // Reading the thread is what marks messages read on the server; do it
        // only when the thread is actually on screen, so a hidden tab keeps
        // its unread badge. The reconciliation pull covers the rest.
        if (document.visibilityState === "visible") {
          await api.get(`/api/chat/${conversationId}/messages`).catch(() => {});
        }
      }
      await loadContacts();
      await refreshChatUnread();
    };
    socket.on("chat:message", onMessage);
    return () => socket.off("chat:message", onMessage);
  }, [loadContacts, refreshChatUnread]);

  // Slow reconciliation for the open thread if the socket ever drops.
  useEffect(() => {
    const conv = convRef.current;
    if (!conv) return;
    let alive = true;

    const pull = async () => {
      try {
        const data = await api.get(`/api/chat/${conv}/messages`);
        if (!alive) return;
        setMessages((prev) =>
          prev.length && data.messages.length && prev[prev.length - 1]._id === data.messages[data.messages.length - 1]._id
            ? prev
            : data.messages
        );
      } catch {
        /* silent — keep the last good thread on screen */
      }
    };

    pull();
    const id = setInterval(() => {
      if (document.visibilityState === "visible") pull();
    }, POLL_MS);
    return () => { alive = false; clearInterval(id); };
  }, [active?.conversationId]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [messages.length, active?.conversationId]);

  const openConversation = useCallback((conv) => {
    setActive(conv);
    setMessages([]);
    setThreadLoading(true);
    return api
      .get(`/api/chat/${conv.conversationId}/messages`)
      .then((d) => { if (convRef.current?.conversationId === conv.conversationId) setMessages(d.messages); })
      .catch((e) => { if (convRef.current?.conversationId === conv.conversationId) toastError(toast, e); })
      .finally(async () => {
        if (convRef.current?.conversationId !== conv.conversationId) return;
        setThreadLoading(false);
        // Reading the thread clears its unread state on the server, so pull
        // the counters straight away instead of waiting for the next poll.
        await loadContacts();
        await refreshChatUnread();
      });
  }, [toast, loadContacts, refreshChatUnread]);

  const send = async (e) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text || sending) return;
    setSending(true);
    try {
      const res = await api.post(`/api/chat/${active.conversationId}/messages`, { text });
      // The socket push can arrive before this response; keep one copy.
      setMessages((m) =>
        m.some((existing) => existing._id === res.message._id) ? m : [...m, res.message]
      );
      setDraft("");
      await loadContacts();
    } catch (err) {
      toastError(toast, err);
    } finally {
      setSending(false);
    }
  };

  // Conversations with unread messages that are NOT the one on screen — these
  // are exactly the messages the sidebar badge is counting.
  const unreadElsewhere = useMemo(() => {
    const list = [];
    if (contacts.general?.unread > 0) {
      list.push({ ...GENERAL, unread: contacts.general.unread });
    }
    for (const c of contacts.contacts) {
      if (c.unread > 0) {
        list.push({
          conversationId: c.conversationId,
          title: c.name,
          subtitle: personSubtitle(c),
          unread: c.unread,
          lastMessage: c.lastMessage,
        });
      }
    }
    return list.filter((u) => u.conversationId !== active?.conversationId);
  }, [contacts, active?.conversationId]);

  const grouped = useMemo(() => {
    const q = query.trim().toLowerCase();
    const matching = contacts.contacts.filter((c) =>
      c.name.toLowerCase().includes(q)
    );

    return ROLE_GROUPS.map((group) => ({
      ...group,
      people: matching
        .filter((c) => contactGroup(c) === group.role)
        .sort((a, b) => a.name.localeCompare(b.name)),
    })).filter((group) => group.people.length > 0);
  }, [contacts.contacts, query]);

  if (loading) {
    return <div className="spinner-wrap"><Spinner /></div>;
  }

  return (
    <div className="chat-layout">
      <aside className="chat-sidebar">
        <div className="chat-search">
          <Search size={15} />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search people..."
            aria-label="Search people"
          />
        </div>

        <div className="chat-list">
          <button
            type="button"
            className={`chat-item ${active?.conversationId === "general" ? "active" : ""} ${contacts.general?.unread > 0 ? "unread" : ""}`}
            onClick={() => openConversation(GENERAL)}
          >
            <span className="avatar avatar-general"><Users size={17} /></span>
            <span className="chat-item-body">
              <span className="chat-item-name">General</span>
              <span className="chat-item-sub">
                {contacts.general?.lastMessage
                  ? `${contacts.general.lastMessage.mine ? "You: " : ""}${contacts.general.lastMessage.text}`
                  : "Company-wide channel"}
              </span>
            </span>
            {contacts.general?.unread > 0 && <span className="nav-badge">{contacts.general.unread}</span>}
          </button>

          <div className="chat-list-label">Direct messages</div>

          {grouped.length === 0 && (
            <div className="chat-list-empty">No one matches that search.</div>
          )}

          {grouped.map((group) => (
            <div key={group.role} className="chat-role-group">
              <div className="chat-list-label chat-role-group-label">{group.label}</div>
              {group.people.map((c) => (
                <button
                  type="button"
                  key={c._id}
                  className={`chat-item ${active?.conversationId === c.conversationId ? "active" : ""} ${c.unread > 0 ? "unread" : ""}`}
                  onClick={() =>
                    openConversation({
                      conversationId: c.conversationId,
                      title: c.name,
                      subtitle: personSubtitle(c),
                    })
                  }
                >
                  {photoOf(c) ? (
                    <img className="avatar avatar-img" src={photoOf(c)} alt={`${c.name} profile`} />
                  ) : (
                    <span className="avatar">{initials(c.name)}</span>
                  )}
                  <span className="chat-item-body">
                    <span className="chat-item-name">{c.name}</span>
                    <span className="chat-item-sub">
                      {c.lastMessage
                        ? `${c.lastMessage.mine ? "You: " : ""}${c.lastMessage.text}`
                        : personSubtitle(c)}
                    </span>
                  </span>
                  {c.unread > 0 && <span className="nav-badge">{c.unread}</span>}
                </button>
              ))}
            </div>
          ))}
        </div>
      </aside>

      <section className="chat-thread">
        <header className="chat-thread-head">
          <h3>{active?.title || "Chat"}</h3>
          <span className="chat-thread-sub">{active?.subtitle}</span>
        </header>

        {unreadElsewhere.length > 0 && (
          <div className="chat-unread-banner" role="status">
            {unreadElsewhere.map((u) => (
              <button
                key={u.conversationId}
                type="button"
                className="chat-unread-item"
                onClick={() =>
                  openConversation({
                    conversationId: u.conversationId,
                    title: u.title,
                    subtitle: u.subtitle,
                  })
                }
              >
                <span className="chat-unread-dot" />
                <span>
                  <b>{u.unread}</b> new message{u.unread > 1 ? "s" : ""} from <b>{u.title}</b>
                  {u.lastMessage?.text ? `: "${u.lastMessage.text}"` : ""}
                </span>
                <span className="chat-unread-open">Open</span>
              </button>
            ))}
          </div>
        )}

        <div className="chat-messages">
          {threadLoading && <div className="spinner-wrap"><Spinner size={18} /></div>}

          {!threadLoading && messages.length === 0 && (
            <EmptyState
              icon={MessageSquare}
              title="No messages yet"
              hint={
                unreadElsewhere.length
                  ? "You have unread messages in another conversation — open it above."
                  : "Say hello — messages arrive instantly."
              }
            />
          )}

          {messages.map((m) => {
            const mine = String(m.sender?._id) === String(user?._id);
            return (
              <div key={m._id} className={`chat-msg ${mine ? "mine" : ""}`}>
                {!mine &&
                  (photoOf(m.sender) ? (
                    <img
                      className="avatar avatar-sm avatar-img"
                      src={photoOf(m.sender)}
                      alt={`${m.sender?.name} profile`}
                    />
                  ) : (
                    <span className="avatar avatar-sm">{initials(m.sender?.name)}</span>
                  ))}
                <div className="chat-bubble-wrap">
                  {!mine && <span className="chat-msg-author">{m.sender?.name}</span>}
                  <div className="chat-bubble">{m.text}</div>
                  <span className="chat-msg-time">{clockOf(m.createdAt)}</span>
                </div>
              </div>
            );
          })}
          <div ref={endRef} />
        </div>

        <form className="chat-composer" onSubmit={send}>
          <input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={active ? `Message ${active.title}...` : "Pick a conversation"}
            disabled={!active || sending}
            aria-label="Message text"
          />
          <button type="submit" className="btn btn-primary" disabled={!draft.trim() || sending}>
            <Send size={15} /> Send
          </button>
        </form>
      </section>
    </div>
  );
}
