import { useCallback, useEffect, useState } from "react";
import api from "../api/client";
import { getErrorMessage } from "../utils/format";
import Alert from "./Alert";
import Spinner from "./Spinner";

const TABS = [
  { key: "pending", label: "Pending applications" },
  { key: "volunteers", label: "Volunteers" },
  { key: "participants", label: "Participants" },
];

// Shown to the event owner (or an admin): review volunteers, mark attendance, export the list.
export default function RegistrationsPanel({ eventId, onChanged }) {
  const [regs, setRegs] = useState([]);
  const [tab, setTab] = useState("pending");
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await api.get(`/api/events/${eventId}/registrations`);
      setRegs(res.data);
    } catch (err) {
      setMessage({ type: "error", text: getErrorMessage(err, "Could not load registrations.") });
    } finally {
      setLoading(false);
    }
  }, [eventId]);

  useEffect(() => {
    load();
  }, [load]);

  const run = async (request, successText) => {
    setBusy(true);
    setMessage(null);
    try {
      await request();
      await load();
      if (onChanged) onChanged();
      if (successText) setMessage({ type: "success", text: successText });
    } catch (err) {
      setMessage({ type: "error", text: getErrorMessage(err, "Action failed.") });
    } finally {
      setBusy(false);
    }
  };

  const review = (userId, status) =>
    run(
      () => api.patch(`/api/events/${eventId}/registrations/${userId}/review`, { status }),
      status === "confirmed" ? "Volunteer approved." : "Application rejected."
    );

  const setAttended = (userId, attended) =>
    run(() => api.patch(`/api/events/${eventId}/registrations/${userId}/attendance`, { attended }));

  const remove = (user) => {
    if (!window.confirm(`Remove ${user.name} from this event?`)) return;
    run(() => api.delete(`/api/events/${eventId}/participants/${user._id}`), "Removed.");
  };

  const exportCsv = async () => {
    try {
      const res = await api.get(`/api/events/${eventId}/attendees.csv`, { responseType: "blob" });
      const url = URL.createObjectURL(res.data);
      const link = document.createElement("a");
      link.href = url;
      link.download = "attendees.csv";
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setMessage({ type: "error", text: "Could not export the attendee list." });
    }
  };

  const lists = {
    pending: regs.filter((r) => r.type === "volunteer" && r.status === "pending"),
    volunteers: regs.filter((r) => r.type === "volunteer" && r.status === "confirmed"),
    participants: regs.filter((r) => r.type === "participant" && r.status === "confirmed"),
  };
  const current = lists[tab];

  return (
    <div className="detail-card" style={{ marginTop: "20px" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
        <h3 style={{ margin: 0 }}>People</h3>
        <button type="button" className="btn-plain secondary" onClick={exportCsv}>Export CSV</button>
      </div>

      <div className="toolbar" role="tablist" style={{ marginTop: "12px" }}>
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            role="tab"
            aria-selected={tab === t.key}
            className={`btn-plain ${tab === t.key ? "" : "secondary"}`}
            onClick={() => setTab(t.key)}
          >
            {t.label} ({lists[t.key].length})
          </button>
        ))}
      </div>

      <Alert type={message?.type}>{message?.text}</Alert>

      {loading ? (
        <Spinner />
      ) : current.length === 0 ? (
        <p className="empty-text">Nobody here yet.</p>
      ) : (
        <ul className="people-list">
          {current.map((r) => (
            <li key={r._id}>
              <div>
                {r.user.name}
                <small>{r.user.email}</small>
              </div>
              <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
                {tab === "pending" ? (
                  <>
                    <button type="button" className="btn-plain" disabled={busy} onClick={() => review(r.user._id, "confirmed")}>Approve</button>
                    <button type="button" className="btn-plain danger" disabled={busy} onClick={() => review(r.user._id, "rejected")}>Reject</button>
                  </>
                ) : (
                  <>
                    <label style={{ display: "flex", gap: "6px", alignItems: "center", fontSize: "0.9rem" }}>
                      <input
                        type="checkbox"
                        style={{ width: "auto" }}
                        checked={r.attended}
                        disabled={busy}
                        onChange={(e) => setAttended(r.user._id, e.target.checked)}
                      />
                      Attended
                    </label>
                    <button type="button" className="btn-plain danger" disabled={busy} onClick={() => remove(r.user)}>Remove</button>
                  </>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
