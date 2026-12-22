import { Link } from "react-router-dom";
import { formatEventDate } from "../utils/format";

export function categoryClass(category) {
  return `badge badge-${category ? category.toLowerCase().replace(/\s+/g, "-") : "other"}`;
}

// action: optional node rendered at the bottom (Join / Leave buttons)
export default function EventCard({ event, action, showOrganiser = false }) {
  const id = event._id || event.id;
  const full = (event.seatsLeft ?? 1) <= 0;

  return (
    <div className="event-card">
      <h3>
        <Link to={`/events/${id}`} className="event-card-link">
          {event.title}
        </Link>
      </h3>
      <div className="card-badges">
        <span className={categoryClass(event.category)}>{event.category || "Other"}</span>
        {event.status && event.status !== "published" && (
          <span className={`status-pill status-${event.status}`}>{event.status}</span>
        )}
      </div>
      {showOrganiser && event.createdBy?.name && (
        <p className="organiser-line">
          <span>Organiser:</span> {event.createdBy.name}
        </p>
      )}
      <p>
        <span>Date:</span> {formatEventDate(event.date)}
      </p>
      <p>
        <span>Location:</span> {event.location}
      </p>
      <p>
        <span>Seats:</span> {full ? "Full" : `${event.seatsLeft} of ${event.capacity} left`}
      </p>
      {action}
    </div>
  );
}
