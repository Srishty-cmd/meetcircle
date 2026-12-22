import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import api from "../api/client";
import { formatEventDate } from "../utils/format";

const POLL_MS = 30000;

export default function NotificationBell() {
  const [data, setData] = useState({ unread: 0, items: [] });
  const [open, setOpen] = useState(false);
  const box = useRef(null);

  const load = useCallback(async () => {
    try {
      const res = await api.get("/api/notifications");
      setData(res.data);
    } catch {
      /* the bell is optional; ignore network errors */
    }
  }, []);

  useEffect(() => {
    load();
    const timer = setInterval(load, POLL_MS);
    return () => clearInterval(timer);
  }, [load]);

  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => {
      if (box.current && !box.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);

  const toggle = () => {
    setOpen((v) => !v);
    load();
  };

  const markAll = async () => {
    await api.patch("/api/notifications/read-all").catch(() => {});
    load();
  };

  const openItem = async (n) => {
    setOpen(false);
    if (!n.read) {
      await api.patch(`/api/notifications/${n._id}/read`).catch(() => {});
      load();
    }
  };

  return (
    <div className="bell" ref={box}>
      <button type="button" className="bell-btn" onClick={toggle} aria-label={`Notifications, ${data.unread} unread`} aria-expanded={open}>
        🔔{data.unread > 0 && <span className="bell-count">{data.unread > 9 ? "9+" : data.unread}</span>}
      </button>
      {open && (
        <div className="bell-panel" role="region" aria-label="Notifications">
          <div className="bell-head">
            <strong>Notifications</strong>
            {data.unread > 0 && (
              <button type="button" className="bell-link" onClick={markAll}>
                Mark all read
              </button>
            )}
          </div>
          {data.items.length === 0 ? (
            <p className="bell-empty">Nothing yet.</p>
          ) : (
            <ul>
              {data.items.map((n) => {
                const inner = (
                  <>
                    <span>{n.message}</span>
                    <small>{formatEventDate(n.createdAt)}</small>
                  </>
                );
                return (
                  <li key={n._id} className={n.read ? "" : "unread"}>
                    {n.event ? (
                      <Link to={`/events/${n.event}`} onClick={() => openItem(n)}>
                        {inner}
                      </Link>
                    ) : (
                      <button type="button" onClick={() => openItem(n)}>
                        {inner}
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
