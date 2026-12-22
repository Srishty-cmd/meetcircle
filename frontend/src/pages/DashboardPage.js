import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import api from "../api/client";
import { getErrorMessage } from "../utils/format";
import EventCard from "../components/EventCard";
import Alert from "../components/Alert";
import Spinner from "../components/Spinner";

const FILTERS = ["all", "draft", "published", "completed", "cancelled"];

export default function DashboardPage() {
  const navigate = useNavigate();
  const [events, setEvents] = useState([]);
  const [filter, setFilter] = useState("all");
  const [openId, setOpenId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState(null);

  const load = useCallback(async () => {
    try {
      const res = await api.get("/api/events/managed");
      setEvents(res.data);
      setError("");
    } catch (err) {
      setError(getErrorMessage(err, "Could not load your events."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const run = async (request, successText) => {
    setMessage(null);
    try {
      await request();
      await load();
      setMessage({ type: "success", text: successText });
    } catch (err) {
      setMessage({ type: "error", text: getErrorMessage(err, "Action failed.") });
    }
  };

  const setStatus = (id, status, text) => run(() => api.put(`/api/events/${id}`, { status }), text);

  const shown = filter === "all" ? events : events.filter((e) => e.status === filter);

  const actions = (e) => {
    const id = e._id;
    const editable = ["draft", "published"].includes(e.status);
    return (
      <>
        <div className="dashboard-actions">
          <button type="button" className="btn-dashboard btn-dashboard-view" onClick={() => navigate(`/events/${id}`)}>View</button>
          {editable && (
            <button type="button" className="btn-dashboard btn-dashboard-edit" onClick={() => navigate(`/events/${id}/edit`)}>Edit</button>
          )}
          <button type="button" className="btn-dashboard btn-dashboard-view" onClick={() => setOpenId(openId === id ? null : id)}>
            {openId === id ? "Hide people" : `People (${e.participants.length})`}
          </button>
          {e.status === "draft" && (
            <button type="button" className="btn-dashboard btn-dashboard-edit" onClick={() => setStatus(id, "published", "Event published.")}>Publish</button>
          )}
          {editable && (
            <button type="button" className="btn-dashboard btn-dashboard-delete"
              onClick={() => window.confirm("Cancel this event? Registration will close.") && setStatus(id, "cancelled", "Event cancelled.")}>
              Cancel event
            </button>
          )}
          <button type="button" className="btn-dashboard btn-dashboard-delete"
            onClick={() => window.confirm("Delete this event and all its registrations? This cannot be undone.") && run(() => api.delete(`/api/events/${id}`), "Event deleted.")}>
            Delete
          </button>
        </div>
        {openId === id && (
          <div className="dashboard-detail">
            {e.participants.length === 0 ? (
              <p className="empty-text">Nobody has registered yet.</p>
            ) : (
              <ul className="people-list">
                {e.participants.map((p) => (
                  <li key={p._id}>
                    <div>{p.name}<small>{p.email} · {p.role}</small></div>
                    <button type="button" className="btn-dashboard btn-dashboard-delete"
                      onClick={() => window.confirm(`Remove ${p.name}?`) && run(() => api.delete(`/api/events/${id}/participants/${p._id}`), "Participant removed.")}>
                      Remove
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </>
    );
  };

  return (
    <section className="page-section">
      <h2 className="page-title">Dashboard</h2>
      <div className="dashboard-next-step">
        <p>Plan an event with the AI assistant: timelines, requirements and saved prep in one place.</p>
        <button type="button" className="dashboard-next-step-btn" onClick={() => navigate("/event-prep")}>
          Go to Event Prep
        </button>
      </div>
      <div className="toolbar" style={{ alignItems: "center" }}>
        <label htmlFor="status-filter">Show</label>
        <select id="status-filter" value={filter} onChange={(e) => setFilter(e.target.value)}>
          {FILTERS.map((f) => (
            <option key={f} value={f}>{f === "all" ? "All statuses" : f}</option>
          ))}
        </select>
        <Link to="/create" style={{ marginLeft: "auto" }}><button className="btn-plain" type="button">New event</button></Link>
      </div>
      <Alert type={message?.type}>{message?.text}</Alert>
      {loading ? (
        <Spinner />
      ) : error ? (
        <Alert type="error">{error}</Alert>
      ) : shown.length === 0 ? (
        <p className="empty-text">No events here yet. <Link to="/create">Create one</Link>.</p>
      ) : (
        <div className="event-grid">
          {shown.map((e) => (
            <EventCard key={e._id} event={e} action={actions(e)} />
          ))}
        </div>
      )}
    </section>
  );
}
