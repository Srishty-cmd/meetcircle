import { useCallback, useEffect, useState } from "react";
import api from "../api/client";
import { useAuth } from "../context/AuthContext";
import { EVENT_CATEGORIES } from "../constants";
import { getErrorMessage } from "../utils/format";
import HomeIntro from "../components/HomeIntro";
import EventCard from "../components/EventCard";
import Alert from "../components/Alert";
import Spinner from "../components/Spinner";

const PAGE_SIZE = 9;

export default function HomePage() {
  const { user } = useAuth();
  const [events, setEvents] = useState([]);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [upcomingOnly, setUpcomingOnly] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState(null);
  const [busyId, setBusyId] = useState(null);

  const load = useCallback(async () => {
    try {
      const res = await api.get("/api/events", {
        params: {
          q: search || undefined,
          category: category || undefined,
          upcoming: upcomingOnly ? "true" : undefined,
          page,
          limit: PAGE_SIZE,
        },
      });
      setEvents(res.data);
      setTotalPages(Number(res.headers["x-total-pages"]) || 1);
      setError("");
    } catch (err) {
      setError(getErrorMessage(err, "Failed to load events. Check that the backend and MongoDB are running."));
    } finally {
      setLoading(false);
    }
  }, [search, category, upcomingOnly, page]);

  // Debounce typing in the search box.
  useEffect(() => {
    const timer = setTimeout(load, 250);
    return () => clearTimeout(timer);
  }, [load]);

  // A new search or filter starts again from page 1.
  useEffect(() => {
    setPage(1);
  }, [search, category, upcomingOnly]);

  const act = async (id, request, successText) => {
    setBusyId(id);
    setMessage(null);
    try {
      await request();
      await load();
      setMessage({ type: "success", text: successText });
    } catch (err) {
      setMessage({ type: "error", text: getErrorMessage(err, "Something went wrong.") });
    } finally {
      setBusyId(null);
      setTimeout(() => setMessage(null), 3500);
    }
  };

  const join = (id) => act(id, () => api.post(`/api/events/join/${id}`), "You joined the event.");
  const leave = (id) => {
    if (!window.confirm("Leave this event?")) return;
    act(id, () => api.delete(`/api/events/${id}/registration`), "You left the event.");
  };

  const renderAction = (e) => {
    const id = e._id;
    const busy = busyId === id;
    if (!user) return <p className="page-subtitle" style={{ margin: 0 }}>Log in to join.</p>;
    if (e.myRegistrationStatus === "confirmed") {
      return <button onClick={() => leave(id)} disabled={busy}>{busy ? "Leaving..." : "Leave"}</button>;
    }
    const full = (e.seatsLeft ?? 1) <= 0;
    return (
      <button onClick={() => join(id)} disabled={busy || full}>
        {busy ? "Joining..." : full ? "Full" : "Join"}
      </button>
    );
  };

  return (
    <section className="page-section home-page">
      <HomeIntro />
      <div className="toolbar">
        <input
          aria-label="Search events"
          placeholder="Search by title, place or description"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <select aria-label="Filter by category" value={category} onChange={(e) => setCategory(e.target.value)}>
          <option value="">All categories</option>
          {EVENT_CATEGORIES.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>
        <label style={{ display: "flex", alignItems: "center", gap: "6px" }}>
          <input type="checkbox" checked={upcomingOnly} onChange={(e) => setUpcomingOnly(e.target.checked)} style={{ width: "auto" }} />
          Upcoming only
        </label>
      </div>

      <Alert type={message?.type}>{message?.text}</Alert>
      {loading ? (
        <Spinner />
      ) : error ? (
        <Alert type="error">{error}</Alert>
      ) : events.length === 0 ? (
        <p className="empty-text">No events match. Try a different search or filter.</p>
      ) : (
        <div className="event-grid">
          {events.map((e) => (
            <EventCard key={e._id} event={e} action={renderAction(e)} />
          ))}
        </div>
      )}

      {totalPages > 1 && (
        <div className="pagination">
          <button type="button" onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page <= 1}>Previous</button>
          <span>Page {page} of {totalPages}</span>
          <button type="button" onClick={() => setPage((p) => Math.min(totalPages, p + 1))} disabled={page >= totalPages}>Next</button>
        </div>
      )}
    </section>
  );
}
