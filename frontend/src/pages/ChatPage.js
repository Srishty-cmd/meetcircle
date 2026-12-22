import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { io } from "socket.io-client";
import { JitsiMeeting } from "@jitsi/react-sdk";
import api, { API_BASE, getStoredToken } from "../api/client";
import { useAuth } from "../context/AuthContext";
import { formatEventDate, getErrorMessage } from "../utils/format";
import SecureMedia from "../components/SecureMedia";
import Alert from "../components/Alert";
import Spinner from "../components/Spinner";
import "./Groups.css";

const PAGE = 50;

export default function ChatPage() {
  const { user } = useAuth();
  const [groups, setGroups] = useState([]);
  const [active, setActive] = useState(null);
  const [messages, setMessages] = useState([]);
  const [hasMore, setHasMore] = useState(false);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [showMeeting, setShowMeeting] = useState(false);
  const [showMembers, setShowMembers] = useState(false);
  const [uploading, setUploading] = useState(false);

  const socketRef = useRef(null);
  const activeIdRef = useRef(null);
  const endRef = useRef(null);
  const fileRef = useRef(null);

  const scrollToEnd = () => setTimeout(() => endRef.current?.scrollIntoView({ behavior: "smooth" }), 50);

  const loadGroups = useCallback(async () => {
    try {
      const res = await api.get("/api/groups");
      setGroups(res.data);
    } catch (err) {
      setError(getErrorMessage(err, "Could not load your chats."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadGroups();
  }, [loadGroups]);

  // One authenticated socket for the whole page.
  useEffect(() => {
    const token = getStoredToken();
    if (!token) return undefined;
    const socket = io(API_BASE || undefined, { auth: { token } });
    socketRef.current = socket;

    socket.on("connect", () => {
      // After a reconnect the server has forgotten our rooms, so join again.
      if (activeIdRef.current) socket.emit("joinRoom", activeIdRef.current, () => {});
    });
    socket.on("connect_error", (err) => setError(`Chat connection failed: ${err.message}`));
    socket.on("message", (msg) => {
      if (String(msg.groupId) !== activeIdRef.current) return;
      setMessages((prev) => (prev.some((m) => m._id === msg._id) ? prev : [...prev, msg]));
      scrollToEnd();
    });
    socket.on("messageDeleted", ({ groupId, messageId }) => {
      if (groupId === activeIdRef.current) setMessages((prev) => prev.filter((m) => m._id !== messageId));
    });
    socket.on("memberRemoved", ({ groupId }) => {
      if (groupId === activeIdRef.current) loadGroups();
    });
    socket.on("removedFromGroup", ({ groupId }) => {
      if (groupId === activeIdRef.current) {
        activeIdRef.current = null;
        setActive(null);
        setNotice("You were removed from that chat.");
      }
      loadGroups();
    });

    return () => socket.disconnect();
  }, [loadGroups]);

  const openGroup = async (group) => {
    setError(null);
    setNotice(null);
    socketRef.current?.emit("joinRoom", group._id, async (ack) => {
      if (!ack?.ok) {
        setError(ack?.message || "Could not open this chat.");
        return;
      }
      activeIdRef.current = group._id;
      setActive(group);
      setShowMeeting(false);
      try {
        const res = await api.get(`/api/groups/${group._id}/messages`, { params: { limit: PAGE } });
        setMessages(res.data);
        setHasMore(res.data.length === PAGE);
        scrollToEnd();
      } catch (err) {
        setError(getErrorMessage(err, "Could not load messages."));
      }
    });
  };

  const closeGroup = () => {
    if (activeIdRef.current) socketRef.current?.emit("leaveRoom", activeIdRef.current);
    activeIdRef.current = null;
    setActive(null);
    setMessages([]);
  };

  const loadEarlier = async () => {
    if (!messages.length) return;
    try {
      const res = await api.get(`/api/groups/${active._id}/messages`, {
        params: { before: messages[0]._id, limit: PAGE },
      });
      setMessages((prev) => [...res.data, ...prev]);
      setHasMore(res.data.length === PAGE);
    } catch (err) {
      setError(getErrorMessage(err, "Could not load earlier messages."));
    }
  };

  const send = (e) => {
    e.preventDefault();
    const text = input.trim();
    if (!text) return;
    socketRef.current?.emit("sendMessage", { groupId: active._id, text }, (ack) => {
      if (ack?.ok) {
        setInput("");
        setError(null);
      } else {
        setError(ack?.message || "Message could not be sent.");
      }
    });
  };

  const upload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    if (file.size > 20 * 1024 * 1024) {
      setError("File exceeds the 20 MB limit.");
      return;
    }
    const form = new FormData();
    form.append("file", file);
    setUploading(true);
    try {
      await api.post(`/api/groups/${active._id}/messages/upload`, form);
      setError(null);
    } catch (err) {
      setError(getErrorMessage(err, "Could not upload the file."));
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const deleteMessage = async (id) => {
    if (!window.confirm("Delete this message?")) return;
    try {
      await api.delete(`/api/groups/${active._id}/messages/${id}`);
    } catch (err) {
      setError(getErrorMessage(err, "Could not delete the message."));
    }
  };

  if (!user) return null;

  // ---- inside one chat ----
  if (active) {
    if (showMeeting) {
      return (
        <div className="meeting-container">
          <button className="leave-meeting-btn" onClick={() => setShowMeeting(false)}>
            {active.canModerate ? "End Meeting" : "Leave Meeting"}
          </button>
          <JitsiMeeting
            roomName={active.meetingRoom}
            configOverwrite={{ startWithAudioMuted: true, startWithVideoMuted: true }}
            interfaceConfigOverwrite={{ DISABLE_JOIN_LEAVE_NOTIFICATIONS: true }}
            userInfo={{ displayName: user.name }}
            getIFrameRef={(frame) => {
              frame.style.height = "85vh";
              frame.style.width = "100%";
            }}
          />
        </div>
      );
    }

    return (
      <section className="groups-page chat-layout">
        <div className="chat-header glass-card">
          <div className="chat-header-info" style={{ position: "relative" }}>
            <button className="back-btn" onClick={closeGroup}>← Back</button>
            <h2>{active.name}</h2>
            <button type="button" className="link-button" onClick={() => setShowMembers(true)}>
              {active.members.length} members
            </button>
          </div>
          <button className="jitsi-launch-btn" onClick={() => setShowMeeting(true)}>
            {active.canModerate ? "📹 Host Video Meeting" : "📹 Join Video Meeting"}
          </button>
        </div>

        {active.closed && <Alert type="error">This event was cancelled, so the chat is read-only.</Alert>}
        <Alert type="error">{error}</Alert>

        <div className="chat-messages glass-card">
          {hasMore && (
            <button type="button" className="link-button" onClick={loadEarlier}>Load earlier messages</button>
          )}
          {messages.map((m) => {
            const mine = String(m.sender?._id) === String(user.id);
            return (
              <div key={m._id} className={`chat-bubble ${mine ? "my-msg" : "their-msg"}`}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                  <div className="chat-bubble-sender">{m.sender?.name || "Former member"}</div>
                  {active.canModerate && (
                    <button type="button" onClick={() => deleteMessage(m._id)} title="Delete message"
                      style={{ background: "none", border: "none", color: mine ? "rgba(255,255,255,0.8)" : "#ef4444", cursor: "pointer", padding: "0 0 0 8px" }}>
                      &times;
                    </button>
                  )}
                </div>
                {m.text && <div className="chat-bubble-text">{m.text}</div>}
                {m.fileUrl && <SecureMedia message={m} />}
              </div>
            );
          })}
          <div ref={endRef} />
        </div>

        {showMembers && (
          <div className="members-modal-overlay" onClick={() => setShowMembers(false)}
            style={{ position: "fixed", inset: 0, backgroundColor: "rgba(0,0,0,0.6)", zIndex: 9999, display: "flex", alignItems: "center", justifyContent: "center" }}>
            <div className="glass-card" onClick={(e) => e.stopPropagation()}
              style={{ width: "90%", maxWidth: "400px", maxHeight: "70vh", overflowY: "auto", background: "#fff", color: "#1e293b", borderRadius: "16px", padding: "20px" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <h3 style={{ margin: 0 }}>Members</h3>
                <button type="button" onClick={() => setShowMembers(false)} aria-label="Close"
                  style={{ background: "none", border: "none", fontSize: "24px", cursor: "pointer" }}>&times;</button>
              </div>
              <p style={{ fontSize: "0.85rem", color: "#64748b" }}>
                Members join automatically when they register for the event. The organiser manages them from the event page.
              </p>
              <ul className="people-list">
                {active.members.map((m) => (
                  <li key={m._id}>{m.name}<small style={{ display: "inline", marginLeft: 8 }}>{m.role}</small></li>
                ))}
              </ul>
            </div>
          </div>
        )}

        <form className="chat-input-area glass-card" onSubmit={send}>
          <input type="file" ref={fileRef} onChange={upload} style={{ display: "none" }} accept="image/jpeg,image/png,image/gif,video/mp4,application/pdf" />
          <button type="button" className="attach-btn" onClick={() => fileRef.current.click()} disabled={uploading || active.closed}>
            {uploading ? "⏳" : "📎"}
          </button>
          <textarea
            value={input}
            maxLength={2000}
            disabled={active.closed}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) send(e);
            }}
            placeholder={active.closed ? "Chat closed" : "Type your message..."}
          />
          <button type="submit" className="send-btn" disabled={!input.trim() || active.closed}>Send</button>
        </form>
      </section>
    );
  }

  // ---- list of chats ----
  return (
    <section className="groups-page">
      <div className="groups-header">
        <h2 className="page-title">Event Chats</h2>
        <p className="page-subtitle">
          Every event has its own chat. You join automatically when you register for an event or your volunteer application is approved.
        </p>
      </div>
      <Alert type="error">{error}</Alert>
      <Alert type="success">{notice}</Alert>

      <div className="groups-list">
        {loading ? (
          <Spinner />
        ) : groups.length === 0 ? (
          <p className="empty-text">No chats yet. <Link to="/home">Join an event</Link> to get access to its chat.</p>
        ) : (
          groups.map((g) => (
            <div key={g._id} className="group-card glass-card">
              <h3>{g.name}</h3>
              <p>
                {g.event ? formatEventDate(g.event.date) : ""} · {g.members.length} members
                {g.closed ? " · closed" : ""}
              </p>
              <div className="group-card-actions">
                <button className="join-chat-btn" onClick={() => openGroup(g)}>Enter Chat</button>
              </div>
            </div>
          ))
        )}
      </div>
    </section>
  );
}
