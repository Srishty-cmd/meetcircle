import { useCallback, useEffect, useState } from "react";
import api from "../api/client";
import { useAuth } from "../context/AuthContext";
import { isStaff, getErrorMessage } from "../utils/format";
import Markdown from "../components/Markdown";
import Alert from "../components/Alert";
import Spinner from "../components/Spinner";
import "./EventPrep.css";

function firstMessage(eventName, details) {
  return `Event name: ${eventName.trim()}\n\nOrganizer details / context:\n${details.trim() || "(none provided)"}\n\nProduce the full event prep package as specified in your system instructions.`;
}

function download(filename, text) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/markdown;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

const fileName = (title) => `${title.replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "").toLowerCase() || "event-plan"}.md`;

export default function EventPrepPage() {
  const { user } = useAuth();
  const staff = isStaff(user);

  const [aiConfigured, setAiConfigured] = useState(true);
  const [eventName, setEventName] = useState("");
  const [details, setDetails] = useState("");
  const [linkedEventId, setLinkedEventId] = useState("");
  const [thread, setThread] = useState([]);
  const [editingId, setEditingId] = useState(null);
  const [chatInput, setChatInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState(null);
  const [saved, setSaved] = useState([]);
  const [loadingSaved, setLoadingSaved] = useState(true);
  const [openId, setOpenId] = useState(null);
  const [myEvents, setMyEvents] = useState([]);
  const [printText, setPrintText] = useState(null);

  const loadSaved = useCallback(async () => {
    try {
      const res = await api.get("/api/event-prep/mine");
      setSaved(res.data);
    } catch (err) {
      setMessage({ type: "error", text: getErrorMessage(err, "Could not load saved plans.") });
    } finally {
      setLoadingSaved(false);
    }
  }, []);

  useEffect(() => {
    loadSaved();
    api.get("/api/event-prep/status").then((res) => setAiConfigured(res.data.aiConfigured)).catch(() => {});
    if (staff) api.get("/api/events/managed").then((res) => setMyEvents(res.data)).catch(() => {});
  }, [loadSaved, staff]);

  // Print only the plan: the stylesheet hides everything else while printing.
  useEffect(() => {
    if (printText === null) return undefined;
    const timer = setTimeout(() => {
      window.print();
      setPrintText(null);
    }, 100);
    return () => clearTimeout(timer);
  }, [printText]);

  const generate = async () => {
    if (!eventName.trim()) {
      setMessage({ type: "error", text: "Enter an event name first." });
      return;
    }
    setLoading(true);
    setMessage(null);
    try {
      const res = await api.post("/api/event-prep/chat", { eventName, eventDetails: details });
      setThread([
        { role: "user", content: firstMessage(eventName, details) },
        { role: "assistant", content: res.data.reply },
      ]);
      setEditingId(null);
    } catch (err) {
      setMessage({ type: "error", text: getErrorMessage(err, "Could not reach the AI assistant.") });
    } finally {
      setLoading(false);
    }
  };

  const followUp = async () => {
    const text = chatInput.trim();
    if (!text) return;
    const next = [...thread, { role: "user", content: text }];
    setThread(next);
    setChatInput("");
    setLoading(true);
    setMessage(null);
    try {
      const res = await api.post("/api/event-prep/chat", { eventName, eventDetails: details, messages: next });
      setThread([...next, { role: "assistant", content: res.data.reply }]);
    } catch (err) {
      setThread(thread);
      setChatInput(text);
      setMessage({ type: "error", text: getErrorMessage(err, "Follow-up failed.") });
    } finally {
      setLoading(false);
    }
  };

  const latestBlueprint = () => [...thread].reverse().find((m) => m.role === "assistant")?.content || "";

  const save = async () => {
    const blueprint = latestBlueprint();
    if (!blueprint) return;
    setSaving(true);
    setMessage(null);
    try {
      const body = { title: eventName.trim() || "Untitled plan", details, blueprint, linkedEventId };
      if (editingId) await api.put(`/api/event-prep/${editingId}`, body);
      else await api.post("/api/event-prep/save", body);
      setMessage({ type: "success", text: editingId ? "Plan updated." : "Plan saved to the library below." });
      setEditingId(null);
      await loadSaved();
    } catch (err) {
      setMessage({ type: "error", text: getErrorMessage(err, "Could not save the plan.") });
    } finally {
      setSaving(false);
    }
  };

  const edit = (p) => {
    setEventName(p.title);
    setDetails(p.details || "");
    setLinkedEventId(p.linkedEvent?._id || "");
    setThread([{ role: "user", content: firstMessage(p.title, p.details || "") }, { role: "assistant", content: p.blueprint }]);
    setEditingId(p._id);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const remove = async (id) => {
    if (!window.confirm("Delete this saved plan?")) return;
    try {
      await api.delete(`/api/event-prep/${id}`);
      if (editingId === id) setEditingId(null);
      await loadSaved();
    } catch (err) {
      setMessage({ type: "error", text: getErrorMessage(err, "Delete failed.") });
    }
  };

  return (
    <section className="event-prep-page">
      <div className="event-prep-header">
        <h2 className="page-title">Event Prep</h2>
        <p className="page-subtitle">
          {staff
            ? "Describe your event and the AI assistant builds requirements, a timeline and a checklist. Link a plan to an event to share it with that event's approved volunteers."
            : "Plans shared with you by the organisers of events you volunteer for."}
        </p>
      </div>

      {staff && !aiConfigured && (
        <Alert type="error">
          The AI assistant is not configured on this server, so you will only get a generic template. Add{" "}
          <code className="event-prep-code">OPENAI_API_KEY</code> to the backend <code className="event-prep-code">.env</code> file for tailored plans.
        </Alert>
      )}
      <Alert type={message?.type}>{message?.text}</Alert>

      {staff && (
        <div className="event-prep-layout">
          <div className="event-prep-panel">
            <h3 className="event-prep-panel-title">{editingId ? "Editing a saved plan" : "Event context"}</h3>
            <label htmlFor="prep-event-name">Event name</label>
            <input id="prep-event-name" value={eventName} maxLength={120} placeholder="e.g. Spring Community Hackathon"
              onChange={(e) => setEventName(e.target.value)} />
            <label htmlFor="prep-event-details">Details and goals</label>
            <textarea id="prep-event-details" rows={5} value={details} maxLength={4000}
              placeholder="Audience, size, theme, constraints, partners, date range…"
              onChange={(e) => setDetails(e.target.value)} />
            <button type="button" className="event-prep-primary" onClick={generate} disabled={loading}>
              {loading ? "Working…" : aiConfigured ? "Generate blueprint with AI" : "Get the generic template"}
            </button>

            <label htmlFor="prep-link-event" className="event-prep-link-label">Link to an event (shares it with its volunteers)</label>
            <select id="prep-link-event" value={linkedEventId} onChange={(e) => setLinkedEventId(e.target.value)}>
              <option value="">None</option>
              {myEvents.map((ev) => (
                <option key={ev._id} value={ev._id}>{ev.title}</option>
              ))}
            </select>

            <button type="button" className="event-prep-secondary" onClick={save} disabled={saving || thread.length === 0}>
              {saving ? "Saving…" : editingId ? "Update saved plan" : "Save to library"}
            </button>
            {thread.length > 0 && (
              <button type="button" className="event-prep-secondary" onClick={() => download(fileName(eventName), latestBlueprint())}>
                Download Markdown
              </button>
            )}
          </div>

          <div className="event-prep-chat">
            <h3 className="event-prep-panel-title">Assistant</h3>
            <div className="event-prep-messages" aria-live="polite">
              {thread.length === 0 && (
                <p className="event-prep-placeholder">Fill in the event name and details, then generate a blueprint. You can ask follow-up questions after that.</p>
              )}
              {thread.slice(1).map((m, i) => (
                <div key={i} className={`event-prep-msg event-prep-msg--${m.role}`}>
                  <span className="event-prep-msg-label">{m.role === "user" ? "You" : "Assistant"}</span>
                  {m.role === "assistant" ? <Markdown>{m.content}</Markdown> : <div className="event-prep-msg-body">{m.content}</div>}
                </div>
              ))}
            </div>
            <div className="event-prep-followup">
              <textarea rows={3} maxLength={2000} value={chatInput}
                placeholder={aiConfigured ? "Ask a follow-up (e.g. add a sponsor plan, tighten the day-of schedule)…" : "Follow-up questions need the AI assistant"}
                onChange={(e) => setChatInput(e.target.value)}
                disabled={loading || thread.length === 0 || !aiConfigured} />
              <button type="button" className="event-prep-primary" onClick={followUp}
                disabled={loading || !chatInput.trim() || thread.length === 0 || !aiConfigured}>
                Send
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="event-prep-saved">
        <h3 className="event-prep-panel-title">{staff ? "Saved plans" : "Plans for your events"}</h3>
        {loadingSaved ? (
          <Spinner />
        ) : saved.length === 0 ? (
          <p className="empty-text">{staff ? "No saved plans yet." : "No plans have been shared with you yet."}</p>
        ) : (
          <ul className="event-prep-saved-list">
            {saved.map((p) => (
              <li key={p._id} className="event-prep-saved-card">
                <div className="event-prep-saved-row">
                  <button type="button" className="event-prep-saved-toggle" onClick={() => setOpenId(openId === p._id ? null : p._id)}>
                    {openId === p._id ? "▼" : "▶"} <strong>{p.title}</strong>
                    <span className="event-prep-saved-date">{new Date(p.updatedAt).toLocaleString()}</span>
                  </button>
                  {p.canEdit && (
                    <button type="button" className="event-prep-delete" onClick={() => remove(p._id)}>Delete</button>
                  )}
                </div>
                {p.linkedEvent && <p className="event-prep-linked">Event: {p.linkedEvent.title}</p>}
                {p.createdBy?.name && <p className="event-prep-linked">By {p.createdBy.name}</p>}
                {openId === p._id && (
                  <div className="event-prep-saved-body">
                    <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", marginBottom: "10px" }}>
                      <button type="button" className="btn-plain secondary" onClick={() => download(fileName(p.title), p.blueprint)}>Download Markdown</button>
                      <button type="button" className="btn-plain secondary" onClick={() => setPrintText(p.blueprint)}>Print / save as PDF</button>
                      {p.canEdit && <button type="button" className="btn-plain" onClick={() => edit(p)}>Edit in the assistant</button>}
                    </div>
                    {p.details && (<><p className="event-prep-saved-details-label">Organiser notes</p><p className="event-prep-saved-details">{p.details}</p></>)}
                    <Markdown>{p.blueprint}</Markdown>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>

      {printText !== null && (
        <div id="print-area">
          <Markdown>{printText}</Markdown>
        </div>
      )}
    </section>
  );
}
