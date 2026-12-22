import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import api from "../api/client";
import { EVENT_CATEGORIES } from "../constants";
import { getErrorMessage, toDateInputValue } from "../utils/format";
import Alert from "../components/Alert";
import Spinner from "../components/Spinner";

const EMPTY = {
  title: "",
  description: "",
  date: "",
  endDate: "",
  location: "",
  category: EVENT_CATEGORIES[0],
  capacity: "50",
};

// Used for both "Create event" (/create) and "Edit event" (/events/:id/edit).
export default function EventFormPage() {
  const { id } = useParams();
  const editing = Boolean(id);
  const navigate = useNavigate();
  const [form, setForm] = useState(EMPTY);
  const [seatsTaken, setSeatsTaken] = useState(0);
  const [loading, setLoading] = useState(editing);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState(null);

  useEffect(() => {
    if (!editing) return;
    api
      .get(`/api/events/${id}`)
      .then((res) => {
        const e = res.data;
        setSeatsTaken(e.seatsTaken || 0);
        setForm({
          title: e.title,
          description: e.description,
          date: toDateInputValue(e.date),
          endDate: toDateInputValue(e.endDate),
          location: e.location,
          category: e.category,
          capacity: String(e.capacity),
        });
      })
      .catch((err) => setMessage({ type: "error", text: getErrorMessage(err, "Could not load the event.") }))
      .finally(() => setLoading(false));
  }, [editing, id]);

  const update = (field) => (e) => setForm({ ...form, [field]: e.target.value });

  const submit = async (e, asDraft = false) => {
    e.preventDefault();
    setSaving(true);
    setMessage(null);
    const body = { ...form, capacity: Number(form.capacity) || 50 };
    if (!body.endDate) delete body.endDate;
    try {
      if (editing) {
        await api.put(`/api/events/${id}`, { ...body, endDate: form.endDate || "" });
      } else {
        await api.post("/api/events/create", { ...body, status: asDraft ? "draft" : "published" });
      }
      navigate("/dashboard");
    } catch (err) {
      setMessage({ type: "error", text: getErrorMessage(err, "Could not save the event.") });
      setSaving(false);
    }
  };

  if (loading) return <Spinner />;

  return (
    <section className="page-section narrow">
      <h2 className="page-title">{editing ? "Edit Event" : "Create Event"}</h2>
      <form className="form-card" onSubmit={submit}>
        <label htmlFor="title">Title</label>
        <input id="title" value={form.title} onChange={update("title")} required minLength={3} maxLength={120} />

        <label htmlFor="date">Start date</label>
        <input id="date" type="date" value={form.date} onChange={update("date")} required />

        <label htmlFor="endDate">End date (optional)</label>
        <input id="endDate" type="date" value={form.endDate} min={form.date} onChange={update("endDate")} />

        <label htmlFor="location">Location</label>
        <input id="location" value={form.location} onChange={update("location")} required maxLength={200} />

        <label htmlFor="category">Category</label>
        <select id="category" value={form.category} onChange={update("category")}>
          {EVENT_CATEGORIES.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>

        <label htmlFor="capacity">Capacity (seats){editing && seatsTaken > 0 ? `, at least ${seatsTaken}` : ""}</label>
        <input
          id="capacity"
          type="number"
          min={Math.max(1, seatsTaken)}
          max="10000"
          value={form.capacity}
          onChange={update("capacity")}
          required
        />

        <label htmlFor="description">Description</label>
        <textarea id="description" value={form.description} onChange={update("description")} required maxLength={5000} />

        <button type="submit" disabled={saving}>
          {saving ? "Saving..." : editing ? "Save changes" : "Publish event"}
        </button>
        {!editing && (
          <button type="button" disabled={saving} onClick={(e) => submit(e, true)} style={{ marginTop: "10px" }}>
            Save as draft
          </button>
        )}
        <Alert type={message?.type}>{message?.text}</Alert>
      </form>
    </section>
  );
}
