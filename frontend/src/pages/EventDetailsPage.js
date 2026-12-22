import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import api, { API_BASE } from "../api/client";
import { useAuth } from "../context/AuthContext";
import { formatEventDate, getErrorMessage } from "../utils/format";
import { categoryClass } from "../components/EventCard";
import Alert from "../components/Alert";
import RegistrationsPanel from "../components/RegistrationsPanel";
import Spinner from "../components/Spinner";

export default function EventDetailsPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [event, setEvent] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await api.get(`/api/events/${id}`);
      setEvent(res.data);
      setError("");
    } catch (err) {
      setError(getErrorMessage(err, "Could not load this event."));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  const run = async (request, successText, after) => {
    setBusy(true);
    setMessage(null);
    try {
      await request();
      if (after) after();
      else await load();
      setMessage({ type: "success", text: successText });
    } catch (err) {
      setMessage({ type: "error", text: getErrorMessage(err, "Something went wrong.") });
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <Spinner />;
  if (error) {
    return (
      <section className="page-section narrow">
        <Alert type="error">{error}</Alert>
        <p><Link to="/home">Back to events</Link></p>
      </section>
    );
  }

  const creatorId = event.createdBy?._id || event.createdBy;
  const canManage = user && (user.role === "admin" || (user.role === "core" && String(creatorId) === String(user.id)));
  const myStatus = event.myRegistrationStatus === "cancelled" || event.myRegistrationStatus === "rejected" ? null : event.myRegistrationStatus;
  const joined = myStatus === "confirmed";
  const full = event.seatsLeft <= 0;
  const open = event.status === "published";

  return (
    <section className="page-section narrow" style={{ maxWidth: "760px" }}>
      <p><Link to="/home" className="link-button">← All events</Link></p>
      <div className="detail-card">
        <h2 className="page-title" style={{ marginBottom: "8px" }}>{event.title}</h2>
        <div className="card-badges">
          <span className={categoryClass(event.category)}>{event.category}</span>
          <span className={`status-pill status-${event.status}`}>{event.status}</span>
        </div>

        <div className="detail-meta">
          <p><span>Starts</span>{formatEventDate(event.date)}</p>
          {event.endDate && <p><span>Ends</span>{formatEventDate(event.endDate)}</p>}
          <p><span>Location</span>{event.location}</p>
          <p><span>Seats</span>{full ? "Full" : `${event.seatsLeft} of ${event.capacity} left`}</p>
          <p><span>Organiser</span>{event.createdBy?.name || "Unknown"}</p>
        </div>

        <p style={{ whiteSpace: "pre-wrap" }}>{event.description}</p>

        <Alert type={message?.type}>{message?.text}</Alert>

        <div className="detail-actions">
          {!user && open && <button className="btn-plain" onClick={() => navigate("/login", { state: { from: `/events/${id}` } })}>Log in to join</button>}
          {user && open && !myStatus && user.role !== "volunteer" && (
            <button className="btn-plain" disabled={busy || full}
              onClick={() => run(() => api.post(`/api/events/join/${id}`), "You joined the event.")}>
              {full ? "Event is full" : busy ? "Joining..." : "Join event"}
            </button>
          )}
          {user && open && !myStatus && user.role === "volunteer" && (
            <>
              <button className="btn-plain" disabled={busy || full}
                onClick={() => run(() => api.post(`/api/events/join/${id}`), "You joined the event.")}>
                {full ? "Event is full" : "Join as participant"}
              </button>
              <button className="btn-plain secondary" disabled={busy}
                onClick={() => run(() => api.post(`/api/events/${id}/volunteer`), "Application sent. The organiser will review it.")}>
                Volunteer for this event
              </button>
            </>
          )}
          {myStatus === "pending" && (
            <>
              <span className="status-pill status-draft">Volunteer application pending</span>
              <button className="btn-plain secondary" disabled={busy}
                onClick={() => run(() => api.delete(`/api/events/${id}/registration`), "Application withdrawn.")}>
                Withdraw
              </button>
            </>
          )}
          {joined && (
            <>
              <span className="status-pill status-published">
                {event.myRegistrationType === "volunteer" ? "You are a volunteer" : "You are registered"}
              </span>
              <button className="btn-plain secondary" disabled={busy}
                onClick={() => window.confirm("Leave this event?") && run(() => api.delete(`/api/events/${id}/registration`), "You left the event.")}>
                Leave event
              </button>
            </>
          )}
          {!open && <span className="page-subtitle" style={{ margin: 0 }}>Registration is closed ({event.status}).</span>}
          {event.status !== "draft" && (
            <a className="btn-plain secondary" href={`${API_BASE}/api/events/${id}/calendar.ics`} download>
              Add to calendar
            </a>
          )}
          {canManage && ["draft", "published"].includes(event.status) && (
            <Link to={`/events/${id}/edit`}><button className="btn-plain secondary" type="button">Edit</button></Link>
          )}
          {canManage && (
            <button className="btn-plain danger" disabled={busy}
              onClick={() => window.confirm("Delete this event? This cannot be undone.") && run(() => api.delete(`/api/events/${id}`), "Event deleted.", () => navigate("/dashboard"))}>
              Delete
            </button>
          )}
        </div>
      </div>

      {canManage && <RegistrationsPanel eventId={id} onChanged={load} />}
    </section>
  );
}
