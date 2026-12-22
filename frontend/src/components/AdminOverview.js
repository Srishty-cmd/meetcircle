import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import api from "../api/client";
import { getErrorMessage } from "../utils/format";
import Alert from "./Alert";

function Tile({ label, value, hint, onClick, active }) {
  const body = (
    <>
      <span className="stat-value">{value}</span>
      <span className="stat-label">{label}</span>
      {hint && <span className="stat-hint">{hint}</span>}
    </>
  );
  return onClick ? (
    <button type="button" className={`stat-tile stat-click${active ? " stat-active" : ""}`} onClick={onClick} aria-pressed={active}>
      {body}
    </button>
  ) : (
    <div className="stat-tile">{body}</div>
  );
}

// Numbers for admins. onTogglePending filters the event list to events with waiting volunteer applications.
export default function AdminOverview({ onTogglePending, pendingActive }) {
  const [stats, setStats] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api
      .get("/api/admin/stats")
      .then((res) => setStats(res.data))
      .catch((err) => setError(getErrorMessage(err, "Could not load the overview.")));
  }, []);

  if (error) return <Alert type="error">{error}</Alert>;
  if (!stats) return null;

  const { users, events, seats, registrations, topOrganisers } = stats;
  const fill = seats.capacity ? Math.round((seats.taken / seats.capacity) * 100) : 0;

  return (
    <div className="admin-overview" aria-label="Admin overview">
      <div className="stat-grid">
        <Tile label="Users" value={users.total} hint={`${users.newThisWeek} new this week`} />
        <Tile label="Events" value={events.total} hint={`${events.upcoming} upcoming`} />
        <Tile label="Seats filled" value={`${fill}%`} hint={`${seats.taken} of ${seats.capacity} (published)`} />
        <Tile label="Participants registered" value={registrations.participantsConfirmed} />
        <Tile
          label="Volunteer applications waiting"
          value={registrations.volunteersPending}
          hint={pendingActive ? "Showing only these events" : "Click to filter"}
          onClick={onTogglePending}
          active={pendingActive}
        />
      </div>

      <div className="stat-columns">
        <div className="stat-panel">
          <h3>Users by role</h3>
          <ul>
            {["admin", "core", "volunteer", "participant"].map((r) => (
              <li key={r}><span>{r}</span><strong>{users[r]}</strong></li>
            ))}
          </ul>
          <Link to="/admin/users">Manage users</Link>
        </div>
        <div className="stat-panel">
          <h3>Events by status</h3>
          <ul>
            {["published", "draft", "completed", "cancelled"].map((s) => (
              <li key={s}><span>{s}</span><strong>{events[s]}</strong></li>
            ))}
          </ul>
        </div>
        <div className="stat-panel">
          <h3>Top organisers</h3>
          {topOrganisers.length === 0 ? (
            <p className="bell-empty" style={{ padding: 0 }}>No events yet.</p>
          ) : (
            <ul>
              {topOrganisers.map((o) => (
                <li key={o.id}><span>{o.name}</span><strong>{o.events} event{o.events === 1 ? "" : "s"}</strong></li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
