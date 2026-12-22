import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import api from "../api/client";
import { getErrorMessage } from "../utils/format";
import EventCard from "../components/EventCard";
import Alert from "../components/Alert";
import Spinner from "../components/Spinner";

export default function MyEventsPage() {
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState(null);
  const [busyId, setBusyId] = useState(null);

  const load = useCallback(async () => {
    try {
      const res = await api.get("/api/events/joined-events");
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

  const leave = async (id) => {
    if (!window.confirm("Leave this event?")) return;
    setBusyId(id);
    try {
      await api.delete(`/api/events/${id}/registration`);
      await load();
      setMessage({ type: "success", text: "You left the event." });
    } catch (err) {
      setMessage({ type: "error", text: getErrorMessage(err, "Could not leave the event.") });
    } finally {
      setBusyId(null);
    }
  };

  const upcoming = events.filter((e) => e.status === "published");
  const past = events.filter((e) => e.status !== "published");

  const grid = (list, canLeave) => (
    <div className="event-grid">
      {list.map((e) => (
        <EventCard
          key={e._id}
          event={e}
          action={
            <>
              {e.myRegistrationStatus === "pending" && (
                <p><span className="status-pill status-draft" style={{ marginLeft: 0 }}>Volunteer application pending</span></p>
              )}
              {e.myRegistrationType === "volunteer" && e.myRegistrationStatus === "confirmed" && (
                <p><span className="status-pill status-published" style={{ marginLeft: 0 }}>Volunteer</span></p>
              )}
              {canLeave && (
                <button onClick={() => leave(e._id)} disabled={busyId === e._id}>
                  {busyId === e._id ? "Leaving..." : e.myRegistrationStatus === "pending" ? "Withdraw" : "Leave"}
                </button>
              )}
            </>
          }
        />
      ))}
    </div>
  );

  return (
    <section className="page-section">
      <h2 className="page-title">My Events</h2>
      <p className="page-subtitle">Events you have registered for.</p>
      <Alert type={message?.type}>{message?.text}</Alert>
      {loading ? (
        <Spinner />
      ) : error ? (
        <Alert type="error">{error}</Alert>
      ) : events.length === 0 ? (
        <p className="empty-text">You have not joined any events yet. <Link to="/home">Browse events</Link></p>
      ) : (
        <>
          <h3>Upcoming</h3>
          {upcoming.length ? grid(upcoming, true) : <p className="empty-text">Nothing upcoming.</p>}
          {past.length > 0 && (
            <>
              <h3 style={{ marginTop: "32px" }}>Past and cancelled</h3>
              {grid(past, false)}
            </>
          )}
        </>
      )}
    </section>
  );
}
