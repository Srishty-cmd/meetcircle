import { useState, useEffect, useCallback } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import axios from "axios";
import Home from "./Home";
import Landing from "./Landing";
import EventPrep from "./EventPrep";
import Groups from "./Groups";
import AdminUsers from "./AdminUsers";
import { API_BASE, getStoredToken } from "./api/client";
import { useAuth } from "./context/AuthContext";
import { EVENT_CATEGORIES } from "./constants";

const PATH_TO_PAGE = {
  "/": "landing",
  "/home": "home",
  "/login": "login",
  "/create": "create",
  "/dashboard": "dashboard",
  "/event-prep": "eventPrep",
  "/chatbox": "chatbox",
  "/admin/users": "adminUsers",
};

function toDateInputValue(val) {
  if (!val) return "";
  const d = new Date(val);
  return Number.isNaN(d.getTime()) ? "" : d.toISOString().slice(0, 10);
}

function formatEventDate(val) {
  if (!val) return "—";
  const d = new Date(val);
  return Number.isNaN(d.getTime())
    ? String(val)
    : d.toLocaleDateString(undefined, { dateStyle: "medium" });
}

function normalizePathname(pathname) {
  if (!pathname) return "/";
  const trimmed = pathname.replace(/\/+$/, "") || "/";
  return trimmed;
}

function App() {
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [currentPage, setCurrentPage] = useState(() => {
    const path = normalizePathname(window.location.pathname);
    return PATH_TO_PAGE[path] || "landing";
  });

  useEffect(() => {
    const path = location.pathname;
    if (path.length > 1 && path.endsWith("/")) {
      navigate(
        `${normalizePathname(path)}${location.search}${location.hash}`,
        { replace: true }
      );
      return;
    }
    const key = normalizePathname(location.pathname);
    const page = PATH_TO_PAGE[key];
    if (page) setCurrentPage(page);
    else setCurrentPage("landing");
  }, [location.pathname, location.search, location.hash, navigate]);

  const [darkMode, setDarkMode] = useState(() => {
    return localStorage.getItem("theme") === "dark";
  });

  useEffect(() => {
    if (darkMode) {
      document.body.classList.add("dark-mode");
      localStorage.setItem("theme", "dark");
    } else {
      document.body.classList.remove("dark-mode");
      localStorage.setItem("theme", "light");
    }
  }, [darkMode]);

  const [events, setEvents] = useState([]);
  const [loadingEvents, setLoadingEvents] = useState(true);
  const [eventsError, setEventsError] = useState("");
  const [eventSearch, setEventSearch] = useState("");
  const [eventCategory, setEventCategory] = useState("");

  const [joinedEventIds, setJoinedEventIds] = useState([]);
  const [joinMessage, setJoinMessage] = useState(null);
  const [loadingJoinId, setLoadingJoinId] = useState(null);

  const [loginForm, setLoginForm] = useState({
    email: "",
    password: "",
  });

  const [loginMessage, setLoginMessage] = useState(null);
  const [loadingLogin, setLoadingLogin] = useState(false);
  const [authMode, setAuthMode] = useState("login");

  useEffect(() => {
    if (normalizePathname(location.pathname) === "/register") {
      navigate("/login?mode=register", { replace: true });
    }
  }, [location.pathname, navigate]);

  useEffect(() => {
    if (normalizePathname(location.pathname) !== "/login") return;
    const mode = searchParams.get("mode");
    if (mode === "register") setAuthMode("register");
    else setAuthMode("login");
  }, [location.pathname, searchParams]);

  const [registerForm, setRegisterForm] = useState({
    name: "",
    email: "",
    password: "",
  });
  const [registerMessage, setRegisterMessage] = useState(null);
  const [loadingRegister, setLoadingRegister] = useState(false);

  const getErrorMessage = (err, fallbackMessage) => {
    if (err.response?.data?.message) return err.response.data.message;
    if (err.message) return err.message;
    return fallbackMessage;
  };

  const [createForm, setCreateForm] = useState({
    title: "",
    date: "",
    location: "",
    category: EVENT_CATEGORIES[0],
    capacity: "50",
    description: "",
  });

  const [createMessage, setCreateMessage] = useState(null);
  const [loadingCreate, setLoadingCreate] = useState(false);

  const { user: currentUser, login: authLogin, logout: authLogout } = useAuth();

  const [dashboardExpandedId, setDashboardExpandedId] = useState(null);
  const [dashboardShowParticipantsId, setDashboardShowParticipantsId] = useState(null);
  const [dashboardShowVolunteersId, setDashboardShowVolunteersId] = useState(null);
  const [dashboardShowCoreId, setDashboardShowCoreId] = useState(null);
  const [dashboardEdit, setDashboardEdit] = useState(null);
  const [dashboardSaving, setDashboardSaving] = useState(false);
  const [dashboardMessage, setDashboardMessage] = useState(null);

  // Fetch events from the backend (re-runs when the search or category changes)
  const loadEvents = useCallback(async () => {
    try {
      const res = await axios.get(`${API_BASE}/api/events`, {
        params: { q: eventSearch || undefined, category: eventCategory || undefined },
      });
      setEvents(res.data);
      setEventsError("");
    } catch (err) {
      setEventsError(
        getErrorMessage(err, "Failed to load events. Check backend/MongoDB.")
      );
    } finally {
      setLoadingEvents(false);
    }
  }, [eventSearch, eventCategory]);

  useEffect(() => {
    const timer = setTimeout(loadEvents, 250);
    return () => clearTimeout(timer);
  }, [loadEvents]);

  // ✅ Join event
  const handleJoin = async (id) => {
    const token = getStoredToken();
    if (!token) {
      setJoinMessage({ type: "error", text: "You must log in to join an event." });
      setTimeout(() => setJoinMessage(null), 3500);
      return;
    }

    setJoinMessage(null);
    setLoadingJoinId(id);

    try {
      await axios.post(`${API_BASE}/api/events/join/${id}`, {}, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setJoinedEventIds((prev) => [...prev, id]);

      // Refresh events so seat counts and dashboard lists update instantly
      await loadEvents();

      setJoinMessage({ type: "success", text: "Successfully joined the event!" });
    } catch (err) {
      setJoinMessage({ type: "error", text: getErrorMessage(err, "Failed to join event.") });
    } finally {
      setLoadingJoinId(null);
      setTimeout(() => setJoinMessage(null), 3500);
    }
  };

  const handleLeave = async (id) => {
    const token = getStoredToken();
    if (!token) return;
    if (!window.confirm("Leave this event?")) return;
    setLoadingJoinId(id);
    try {
      await axios.delete(`${API_BASE}/api/events/${id}/registration`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      setJoinedEventIds((prev) => prev.filter((x) => x !== id));
      await loadEvents();
      setJoinMessage({ type: "success", text: "You left the event." });
    } catch (err) {
      setJoinMessage({ type: "error", text: getErrorMessage(err, "Failed to leave event.") });
    } finally {
      setLoadingJoinId(null);
      setTimeout(() => setJoinMessage(null), 3500);
    }
  };

  // ✅ Fetch joined events to persist state
  useEffect(() => {
    if (!currentUser) {
      setJoinedEventIds([]);
      return;
    }
    const token = getStoredToken();
    if (!token) return;
    axios
      .get(`${API_BASE}/api/events/joined-events`, {
        headers: { Authorization: `Bearer ${token}` }
      })
      .then((res) => setJoinedEventIds(res.data.map(e => e._id || e.id)))
      .catch((err) => console.log("Failed to fetch joined events", err));
  }, [currentUser]);

  // ✅ LOGIN HANDLER (REAL BACKEND)
  const handleLoginSubmit = async (e) => {
    e.preventDefault();
    setLoginMessage(null);
    setLoadingLogin(true);

    try {
      const res = await axios.post(
        `${API_BASE}/api/auth/login`,
        loginForm
      );

      authLogin(res.data.token, res.data.user);
      setLoginMessage({ type: "success", text: "Login Successful!" });

      setTimeout(() => {
        navigate("/home");
        setLoadingLogin(false);
      }, 800);
    } catch (err) {
      setLoginMessage({ type: "error", text: getErrorMessage(err, "Login failed") });
      setLoadingLogin(false);
    }
  };

  const handleRegisterSubmit = async (e) => {
    e.preventDefault();
    setRegisterMessage(null);

    const passwordRegex = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]{8,}$/;
    if (!passwordRegex.test(registerForm.password)) {
      setRegisterMessage({
        type: "error",
        text: "Password must be at least 8 characters long, contain an uppercase letter, a lowercase letter, a number, and a special character."
      });
      return;
    }

    setLoadingRegister(true);

    try {
      await axios.post(
        `${API_BASE}/api/auth/register`,
        registerForm
      );

      setRegisterMessage({ type: "success", text: "Registration successful! Please login." });
      setRegisterForm({
        name: "",
        email: "",
        password: "",
      });
      setTimeout(() => {
        setAuthMode("login");
        setRegisterMessage(null);
        setLoadingRegister(false);
      }, 1500);
    } catch (err) {
      setRegisterMessage({ type: "error", text: getErrorMessage(err, "Registration failed") });
      setLoadingRegister(false);
    }
  };

  // ✅ CREATE EVENT
  const handleCreateSubmit = async (e) => {
    e.preventDefault();
    setCreateMessage(null);
    setLoadingCreate(true);

    const token = getStoredToken();
    if (!token) {
      setCreateMessage({
        type: "error",
        text: "You must log in to create an event. Use Login, then try again.",
      });
      setLoadingCreate(false);
      navigate("/login");
      return;
    }

    try {
      await axios.post(
        `${API_BASE}/api/events/create`,
        { ...createForm, capacity: Number(createForm.capacity) || 50 },
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      setCreateMessage({ type: "success", text: "Event Created successfully!" });

      setCreateForm({
        title: "",
        date: "",
        location: "",
        category: EVENT_CATEGORIES[0],
        capacity: "50",
        description: "",
      });

      await loadEvents();
      navigate("/dashboard");
    } catch (err) {
      setCreateMessage({ type: "error", text: getErrorMessage(err, "Error creating event.") });
    } finally {
      setLoadingCreate(false);
    }
  };

  // ✅ UI COMPONENTS

  const renderEvents = () => {
    if (loadingEvents) return <div className="spinner"></div>;
    if (eventsError) return <div className="alert-error">{eventsError}</div>;

    return (
      <div className="event-grid">
        {joinMessage && (
          <div className={`alert-${joinMessage.type}`} style={{ gridColumn: "1 / -1" }}>
            {joinMessage.text}
          </div>
        )}
        {events.length === 0 && (
          <p className="empty-text" style={{ gridColumn: "1 / -1" }}>
            No events match. Try a different search or category.
          </p>
        )}
        {events.map((e) => {
          const eid = e._id || e.id;
          const joined = joinedEventIds.includes(eid);
          const busy = loadingJoinId === eid;
          const full = (e.seatsLeft ?? 1) <= 0;
          return (
            <div key={eid} className="event-card">
              <h3>{e.title}</h3>
              <div className="card-badges">
                <span className={`badge badge-${e.category ? e.category.toLowerCase().replace(/\s+/g, '-') : 'other'}`}>
                  {e.category || 'Other'}
                </span>
              </div>
              <p>
                <span>Date:</span> {formatEventDate(e.date)}
              </p>
              <p>
                <span>Location:</span> {e.location}
              </p>
              <p>
                <span>Seats:</span> {full ? "Full" : `${e.seatsLeft} of ${e.capacity} left`}
              </p>
              {joined ? (
                <button onClick={() => handleLeave(eid)} disabled={busy}>
                  {busy ? "Leaving..." : "Leave"}
                </button>
              ) : (
                <button onClick={() => handleJoin(eid)} disabled={busy || full}>
                  {busy ? "Joining..." : full ? "Full" : "Join"}
                </button>
              )}
            </div>
          );
        })}
      </div>
    );
  };

  const renderHome = () => (
    <section className="page-section home-page">
      <Home />
      <div style={{ display: "flex", gap: "10px", flexWrap: "wrap", margin: "0 0 16px" }}>
        <input
          aria-label="Search events"
          placeholder="Search by title, place or description"
          value={eventSearch}
          onChange={(e) => setEventSearch(e.target.value)}
          style={{ flex: "1 1 240px" }}
        />
        <select
          aria-label="Filter by category"
          value={eventCategory}
          onChange={(e) => setEventCategory(e.target.value)}
        >
          <option value="">All categories</option>
          {EVENT_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </div>
      {renderEvents()}
    </section>
  );

  const renderLogin = () => (
    <section className="page-section narrow">
      <p className="login-back">
        <button
          type="button"
          className="link-button"
          onClick={() => navigate("/")}
        >
          ← Back to MeetCircle
        </button>
      </p>
      <h2 className="page-title">{authMode === "login" ? "Login" : "Register"}</h2>
      {authMode === "login" ? (
        <form className="form-card" onSubmit={handleLoginSubmit}>
          <label htmlFor="email">Email</label>
          <input
            id="email"
            type="email"
            placeholder="Email"
            value={loginForm.email}
            onChange={(e) =>
              setLoginForm({ ...loginForm, email: e.target.value })
            }
          />
          <label htmlFor="password">Password</label>
          <input
            id="password"
            type="password"
            placeholder="Password"
            value={loginForm.password}
            onChange={(e) =>
              setLoginForm({
                ...loginForm,
                password: e.target.value,
              })
            }
          />
          <button type="submit" disabled={loadingLogin}>
            {loadingLogin ? "Logging in..." : "Login"}
          </button>
          {loginMessage && (
            <div className={`alert-${loginMessage.type}`}>
              {loginMessage.text}
            </div>
          )}
          <p className="page-subtitle">
            Don&apos;t have an account?{" "}
            <button
              type="button"
              className="link-button"
              onClick={() => {
                setAuthMode("register");
                navigate("/login?mode=register", { replace: true });
              }}
            >
              Register
            </button>
          </p>
        </form>
      ) : (
        <form className="form-card" onSubmit={handleRegisterSubmit}>
          <label htmlFor="name">Name</label>
          <input
            id="name"
            type="text"
            placeholder="Name"
            value={registerForm.name}
            onChange={(e) =>
              setRegisterForm({ ...registerForm, name: e.target.value })
            }
          />
          <label htmlFor="register-email">Email</label>
          <input
            id="register-email"
            type="email"
            placeholder="Email"
            value={registerForm.email}
            onChange={(e) =>
              setRegisterForm({ ...registerForm, email: e.target.value })
            }
          />
          <label htmlFor="register-password">Password</label>
          <input
            id="register-password"
            type="password"
            placeholder="Password (e.g., StrongP@ssw0rd)"
            value={registerForm.password}
            onChange={(e) =>
              setRegisterForm({ ...registerForm, password: e.target.value })
            }
          />
          <small style={{ display: "block", marginBottom: "15px", color: "#64748b", fontSize: "0.85em" }}>
            Password must be at least 8 characters long, include an uppercase letter, a lowercase letter, a number, and a special character.
          </small>
          <small style={{ display: "block", marginBottom: "15px", color: "#64748b", fontSize: "0.85em" }}>
            New accounts start as participants. An admin can promote you to volunteer or core.
          </small>
          <button type="submit" disabled={loadingRegister}>
            {loadingRegister ? "Registering..." : "Register"}
          </button>
          {registerMessage && (
            <div className={`alert-${registerMessage.type}`}>
              {registerMessage.text}
            </div>
          )}
          <p className="page-subtitle">
            Already have an account?{" "}
            <button
              type="button"
              className="link-button"
              onClick={() => {
                setAuthMode("login");
                navigate("/login", { replace: true });
              }}
            >
              Login
            </button>
          </p>
        </form>
      )}
    </section>
  );

  const renderCreate = () => {
    if (!getStoredToken()) {
      return (
        <section className="page-section narrow">
          <h2 className="page-title">Create Event</h2>
          <div className="alert-error" style={{ marginBottom: "14px" }}>
            You must be logged in to create an event.{" "}
            <button
              type="button"
              className="link-button"
              onClick={() => navigate("/login")}
            >
              Go to Login
            </button>
          </div>
        </section>
      );
    }

    if (!["core", "admin"].includes(currentUser?.role)) {
      return (
        <section className="page-section narrow">
          <h2 className="page-title">Create Event</h2>
          <div className="alert-error" style={{ marginBottom: "14px" }}>
            Access Denied. Only Core Team members can create new events.
          </div>
        </section>
      );
    }

    return (
      <section className="page-section narrow">
        <h2 className="page-title">Create Event</h2>
        <form className="form-card" onSubmit={handleCreateSubmit}>
          <label htmlFor="title">Title</label>
          <input
            id="title"
            placeholder="Title"
            value={createForm.title}
            onChange={(e) =>
              setCreateForm({ ...createForm, title: e.target.value })
            }
          />
          <label htmlFor="date">Date</label>
          <input
            id="date"
            type="date"
            value={createForm.date}
            onChange={(e) =>
              setCreateForm({ ...createForm, date: e.target.value })
            }
          />
          <label htmlFor="location">Location</label>
          <input
            id="location"
            placeholder="Location"
            value={createForm.location}
            onChange={(e) =>
              setCreateForm({
                ...createForm,
                location: e.target.value,
              })
            }
          />
          <label htmlFor="category">Category</label>
          <select
            id="category"
            value={createForm.category}
            onChange={(e) => setCreateForm({ ...createForm, category: e.target.value })}
          >
            {EVENT_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <label htmlFor="capacity">Capacity (seats)</label>
          <input
            id="capacity"
            type="number"
            min="1"
            max="10000"
            value={createForm.capacity}
            onChange={(e) => setCreateForm({ ...createForm, capacity: e.target.value })}
          />
          <label htmlFor="description">Description</label>
          <textarea
            id="description"
            placeholder="Description"
            value={createForm.description}
            onChange={(e) =>
              setCreateForm({
                ...createForm,
                description: e.target.value,
              })
            }
          />
          <button type="submit" disabled={loadingCreate}>
            {loadingCreate ? "Creating..." : "Create"}
          </button>
          {createMessage && (
            <div className={`alert-${createMessage.type}`}>
              {createMessage.text}
            </div>
          )}
        </form>
      </section>
    );
  };

  const renderDashboard = () => {
    const currentUserId = currentUser?.id;

    const isOwner = (ev) => {
      const creatorId = ev.createdBy?._id ?? ev.createdBy;
      return Boolean(
        currentUserId &&
        creatorId &&
        String(currentUserId) === String(creatorId)
      );
    };

    const toggleExpand = (ev) => {
      const id = ev._id || ev.id;
      setDashboardExpandedId((prev) => (prev === id ? null : id));
      setDashboardEdit(null);
      setDashboardMessage(null);
      setDashboardShowParticipantsId(null);
      setDashboardShowVolunteersId(null);
      setDashboardShowCoreId(null);
    };

    const toggleParticipants = (ev) => {
      const id = ev._id || ev.id;
      setDashboardShowParticipantsId((prev) => (prev === id ? null : id));
      setDashboardShowVolunteersId(null);
      setDashboardShowCoreId(null);
      setDashboardExpandedId(null);
      setDashboardEdit(null);
      setDashboardMessage(null);
    };

    const toggleVolunteers = (ev) => {
      const id = ev._id || ev.id;
      setDashboardShowVolunteersId((prev) => (prev === id ? null : id));
      setDashboardShowParticipantsId(null);
      setDashboardShowCoreId(null);
      setDashboardExpandedId(null);
      setDashboardEdit(null);
      setDashboardMessage(null);
    };

    const toggleCore = (ev) => {
      const id = ev._id || ev.id;
      setDashboardShowCoreId((prev) => (prev === id ? null : id));
      setDashboardShowParticipantsId(null);
      setDashboardShowVolunteersId(null);
      setDashboardExpandedId(null);
      setDashboardEdit(null);
      setDashboardMessage(null);
    };

    const handleDashboardRemoveParticipant = async (eventId, participantId) => {
      if (!window.confirm("Remove this participant?")) return;
      const auth = getStoredToken();
      if (!auth) return;
      try {
        const res = await axios.delete(`${API_BASE}/api/events/${eventId}/participants/${participantId}`, {
          headers: { Authorization: `Bearer ${auth}` },
        });

        setEvents(prev => prev.map(e => (e._id || e.id) === eventId ? res.data : e));
        setDashboardMessage({ type: "success", text: "Participant removed." });
      } catch (err) {
        setDashboardMessage({ type: "error", text: getErrorMessage(err, "Failed to remove participant.") });
      }
    };

    const startEdit = (ev) => {
      const id = ev._id || ev.id;
      setDashboardExpandedId(id);
      setDashboardEdit({
        _id: id,
        title: ev.title,
        description: ev.description || "",
        date: toDateInputValue(ev.date),
        location: ev.location || "",
        category: ev.category || EVENT_CATEGORIES[0],
        capacity: String(ev.capacity || 100),
      });
      setDashboardMessage(null);
    };

    const handleDashboardSave = async (e) => {
      e.preventDefault();
      if (!dashboardEdit) return;
      const auth = getStoredToken();
      if (!auth) {
        setDashboardMessage({ type: "error", text: "Log in to save changes." });
        return;
      }
      setDashboardSaving(true);
      setDashboardMessage(null);
      try {
        const { _id, ...rest } = dashboardEdit;
        const body = { ...rest, capacity: Number(rest.capacity) };
        await axios.put(`${API_BASE}/api/events/${_id}`, body, {
          headers: { Authorization: `Bearer ${auth}` },
        });
        await loadEvents();
        setDashboardMessage({ type: "success", text: "Changes saved." });
        setDashboardEdit(null);
        setDashboardExpandedId(null);
      } catch (err) {
        setDashboardMessage({
          type: "error",
          text: getErrorMessage(err, "Could not save changes."),
        });
      } finally {
        setDashboardSaving(false);
      }
    };

    const handleDashboardDelete = async (id) => {
      if (!window.confirm("Are you sure you want to delete this event? This action cannot be undone.")) return;
      const auth = getStoredToken();
      if (!auth) {
        setDashboardMessage({ type: "error", text: "Log in to perform actions." });
        return;
      }
      try {
        await axios.delete(`${API_BASE}/api/events/${id}`, {
          headers: { Authorization: `Bearer ${auth}` },
        });
        await loadEvents();
        setDashboardMessage({ type: "success", text: "Event deleted successfully." });
        setDashboardExpandedId(null);
        setDashboardEdit(null);
      } catch (err) {
        setDashboardMessage({
          type: "error",
          text: getErrorMessage(err, "Could not delete event."),
        });
      }
    };

    return (
      <section className="page-section">
        <h2 className="page-title">Dashboard</h2>
        <div className="dashboard-next-step">
          <p>
            Plan your event with the AI assistant — timelines, requirements, and
            saved prep in one place.
          </p>
          <button
            type="button"
            className="dashboard-next-step-btn"
            onClick={() => navigate("/event-prep")}
          >
            Go to Event Prep
          </button>
        </div>
        <p className="page-subtitle">
          Browse every event in one place. Click <strong>View details</strong> to
          see the full description. If you created an event, use{" "}
          <strong>Edit</strong> to update it and save.
        </p>
        {dashboardMessage && (
          <div
            className={`alert-${dashboardMessage.type}`}
            style={{ marginBottom: "16px" }}
          >
            {dashboardMessage.text}
          </div>
        )}
        {loadingEvents ? (
          <div className="spinner"></div>
        ) : eventsError ? (
          <div className="alert-error">{eventsError}</div>
        ) : events.length === 0 ? (
          <p className="empty-text">No events yet. Create one from Create.</p>
        ) : (
          <div className="event-grid">
            {events.map((ev) => {
              const id = ev._id || ev.id;
              const expanded = dashboardExpandedId === id;
              const showingParticipants = dashboardShowParticipantsId === id;
              const showingVolunteers = dashboardShowVolunteersId === id;
              const showingCore = dashboardShowCoreId === id;
              const editing =
                dashboardEdit && String(dashboardEdit._id) === String(id);
              const owner = isOwner(ev);
              const isCore = ["core", "admin"].includes(currentUser?.role);

              return (
                <div key={id} className="event-card dashboard-event-card">
                  <h3>{ev.title}</h3>
                  <div className="card-badges">
                    <span
                      className={`badge badge-${ev.category
                        ? ev.category.toLowerCase().replace(/\s+/g, "-")
                        : "other"
                        }`}
                    >
                      {ev.category || "Other"}
                    </span>
                  </div>
                  <p>
                    <span>Date:</span> {formatEventDate(ev.date)}
                  </p>
                  <p>
                    <span>Location:</span> {ev.location}
                  </p>
                  {isCore && (
                    <div className="dashboard-actions">
                      <button
                        type="button"
                        className="btn-dashboard btn-dashboard-view"
                        onClick={() => toggleExpand(ev)}
                      >
                        {expanded ? "Hide details" : "View details"}
                      </button>
                      <button
                        type="button"
                        className="btn-dashboard btn-dashboard-view"
                        onClick={() => toggleParticipants(ev)}
                        style={{ backgroundColor: showingParticipants ? '#cbd5e1' : '#3b82f6', color: showingParticipants ? '#1e293b' : 'white' }}
                      >
                        {showingParticipants ? "Hide Participants" : "View Participants"}
                      </button>
                      <button
                        type="button"
                        className="btn-dashboard btn-dashboard-view"
                        onClick={() => toggleVolunteers(ev)}
                        style={{ backgroundColor: showingVolunteers ? '#cbd5e1' : '#10b981', color: showingVolunteers ? '#1e293b' : 'white' }}
                      >
                        {showingVolunteers ? "Hide Volunteers" : "View Volunteers"}
                      </button>
                      <button
                        type="button"
                        className="btn-dashboard btn-dashboard-view"
                        onClick={() => toggleCore(ev)}
                        style={{ backgroundColor: showingCore ? '#cbd5e1' : '#8b5cf6', color: showingCore ? '#1e293b' : 'white' }}
                      >
                        {showingCore ? "Hide Core" : "View Core"}
                      </button>
                      <button
                        type="button"
                        className="btn-dashboard btn-dashboard-edit"
                        onClick={() =>
                          editing ? setDashboardEdit(null) : startEdit(ev)
                        }
                      >
                        {editing ? "Cancel edit" : "Edit"}
                      </button>
                      <button
                        type="button"
                        className="btn-dashboard btn-dashboard-delete"
                        onClick={() => handleDashboardDelete(id)}
                      >
                        Delete
                      </button>
                    </div>
                  )}

                  {!isCore && (
                    <div className="dashboard-actions">
                      <button
                        type="button"
                        className="btn-dashboard btn-dashboard-view"
                        onClick={() => toggleExpand(ev)}
                      >
                        {expanded ? "Hide details" : "View details"}
                      </button>
                      <button
                        type="button"
                        className="btn-dashboard btn-dashboard-view"
                        onClick={() => toggleParticipants(ev)}
                        style={{ backgroundColor: showingParticipants ? '#cbd5e1' : '#3b82f6', color: showingParticipants ? '#1e293b' : 'white' }}
                      >
                        {showingParticipants ? "Hide Participants" : "View Participants"}
                      </button>
                      <button
                        type="button"
                        className="btn-dashboard btn-dashboard-view"
                        onClick={() => toggleVolunteers(ev)}
                        style={{ backgroundColor: showingVolunteers ? '#cbd5e1' : '#10b981', color: showingVolunteers ? '#1e293b' : 'white' }}
                      >
                        {showingVolunteers ? "Hide Volunteers" : "View Volunteers"}
                      </button>
                      <button
                        type="button"
                        className="btn-dashboard btn-dashboard-view"
                        onClick={() => toggleCore(ev)}
                        style={{ backgroundColor: showingCore ? '#cbd5e1' : '#8b5cf6', color: showingCore ? '#1e293b' : 'white' }}
                      >
                        {showingCore ? "Hide Core" : "View Core"}
                      </button>
                    </div>
                  )}

                  {(showingParticipants || showingVolunteers || showingCore) && !editing && (
                    <div className="dashboard-detail">
                      {(() => {
                        const filteredList = ev.participants ? ev.participants.filter(p => {
                          // Catch cases where role is exactly missing and normalize casing
                          const rawRole = p.role ? String(p.role).toLowerCase() : '';

                          if (showingCore) return rawRole === 'core';
                          if (showingVolunteers) return rawRole === 'volunteer';

                          // For Participants view, it should strictly be 'participant'.
                          // But if there's any fallback/undefined role in legacy DB rows, 
                          // safely bin them as a general participant rather than skipping them entirely.
                          if (showingParticipants) {
                            return rawRole === 'participant' || (rawRole !== 'core' && rawRole !== 'volunteer');
                          }
                          return false;
                        }) : [];

                        let titleLabel = "Participants";
                        if (showingVolunteers) titleLabel = "Volunteers";
                        if (showingCore) titleLabel = "Core Members";

                        return (
                          <>
                            <p className="dashboard-detail-label" style={{ marginBottom: '10px' }}>{titleLabel} ({filteredList.length})</p>
                            {filteredList.length === 0 ? (
                              <p style={{ fontSize: '14px', color: '#64748b' }}>No {titleLabel.toLowerCase()} yet.</p>
                            ) : (
                              <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
                                {filteredList.map(p => {
                                  const pId = p._id || p;
                                  const isMe = pId === currentUserId;
                                  return (
                                    <li key={pId} style={{ padding: '10px', borderBottom: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: '#f8fafc', borderRadius: '6px', marginBottom: '6px' }}>
                                      <div>
                                        <span style={{ fontWeight: '600', color: '#1e293b', display: 'block' }}>{p.name || 'Unknown User'} {isMe && '(You)'}</span>
                                        <span style={{ fontSize: '12px', color: '#64748b' }}>{p.email || 'No email provided'} &bull; {p.role || 'user'}</span>
                                      </div>
                                      {isCore && !isMe && (
                                        <button
                                          onClick={() => handleDashboardRemoveParticipant(id, pId)}
                                          style={{ background: 'rgba(239, 68, 68, 0.1)', color: '#ef4444', border: 'none', padding: '6px 12px', borderRadius: '4px', fontSize: '12px', cursor: 'pointer', fontWeight: 'bold' }}
                                        >
                                          Remove
                                        </button>
                                      )}
                                    </li>
                                  );
                                })}
                              </ul>
                            )}
                          </>
                        );
                      })()}
                    </div>
                  )}

                  {expanded && !editing && (
                    <div className="dashboard-detail">
                      <p className="dashboard-detail-label">Description</p>
                      <p className="dashboard-detail-desc">
                        {ev.description || "No description provided."}
                      </p>
                      <p className="dashboard-detail-meta">
                        <span>Category:</span> {ev.category}
                      </p>
                    </div>
                  )}

                  {expanded && editing && dashboardEdit && (
                    <form
                      className="dashboard-edit-form"
                      onSubmit={handleDashboardSave}
                    >
                      <label htmlFor={`dash-title-${id}`}>Title</label>
                      <input
                        id={`dash-title-${id}`}
                        value={dashboardEdit.title}
                        onChange={(e) =>
                          setDashboardEdit({
                            ...dashboardEdit,
                            title: e.target.value,
                          })
                        }
                        required
                      />
                      <label htmlFor={`dash-desc-${id}`}>Description</label>
                      <textarea
                        id={`dash-desc-${id}`}
                        value={dashboardEdit.description}
                        onChange={(e) =>
                          setDashboardEdit({
                            ...dashboardEdit,
                            description: e.target.value,
                          })
                        }
                        required
                      />
                      <label htmlFor={`dash-date-${id}`}>Date</label>
                      <input
                        id={`dash-date-${id}`}
                        type="date"
                        value={dashboardEdit.date}
                        onChange={(e) =>
                          setDashboardEdit({
                            ...dashboardEdit,
                            date: e.target.value,
                          })
                        }
                        required
                      />
                      <label htmlFor={`dash-loc-${id}`}>Location</label>
                      <input
                        id={`dash-loc-${id}`}
                        value={dashboardEdit.location}
                        onChange={(e) =>
                          setDashboardEdit({
                            ...dashboardEdit,
                            location: e.target.value,
                          })
                        }
                        required
                      />
                      <label htmlFor={`dash-cat-${id}`}>Category</label>
                      <select
                        id={`dash-cat-${id}`}
                        value={dashboardEdit.category}
                        onChange={(e) =>
                          setDashboardEdit({ ...dashboardEdit, category: e.target.value })
                        }
                        required
                      >
                        {EVENT_CATEGORIES.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                      <label htmlFor={`dash-cap-${id}`}>Capacity (seats)</label>
                      <input
                        id={`dash-cap-${id}`}
                        type="number"
                        min={Math.max(1, ev.seatsTaken || 1)}
                        max="10000"
                        value={dashboardEdit.capacity}
                        onChange={(e) =>
                          setDashboardEdit({ ...dashboardEdit, capacity: e.target.value })
                        }
                        required
                      />
                      <div className="dashboard-form-actions">
                        <button
                          type="submit"
                          disabled={dashboardSaving}
                        >
                          {dashboardSaving ? "Saving…" : "Save changes"}
                        </button>
                      </div>
                    </form>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    );
  };

  const renderPage = () => {
    switch (currentPage) {
      case "landing":
        return (
          <Landing
            darkMode={darkMode}
            onToggleDark={() => setDarkMode(!darkMode)}
          />
        );
      case "home":
        return renderHome();
      case "login":
        return renderLogin();
      case "create":
        return renderCreate();
      case "dashboard":
        return renderDashboard();
      case "eventPrep":
        return (
          <EventPrep
            apiBase={API_BASE}
            getToken={getStoredToken}
            getErrorMessage={getErrorMessage}
            currentUser={currentUser}
            onNavigateLogin={() => navigate("/login")}
          />
        );
      case "adminUsers":
        return <AdminUsers onNavigateLogin={() => navigate("/login")} />;
      case "chatbox":
        return (
          <Groups
            apiBase={API_BASE}
            getToken={getStoredToken}
            getErrorMessage={getErrorMessage}
            currentUser={currentUser}
            onNavigateLogin={() => navigate("/login")}
          />
        );
      default:
        return (
          <Landing
            darkMode={darkMode}
            onToggleDark={() => setDarkMode(!darkMode)}
          />
        );
    }
  };

  const isLanding = currentPage === "landing";

  return (
    <div className="app-shell">
      {/* Global animated background */}
      <div className="global-orb orb-1"></div>
      <div className="global-orb orb-2"></div>
      <div className="global-orb orb-3"></div>

      {!isLanding && (
        <nav className="top-navbar">
          <h2 className="navbar-brand">
            <button
              type="button"
              className="navbar-brand-btn"
              onClick={() => navigate("/home")}
            >
              MeetCircle
            </button>
          </h2>
          <div className="nav-actions">
            <button type="button" onClick={() => setDarkMode(!darkMode)}>
              {darkMode ? "☀️ Light" : "🌙 Dark"}
            </button>
            <button type="button" onClick={() => navigate("/home")}>
              Home
            </button>
            <button type="button" onClick={() => navigate("/create")}>
              Create
            </button>
            <button type="button" onClick={() => navigate("/dashboard")}>
              Dashboard
            </button>
            <button type="button" onClick={() => navigate("/event-prep")}>
              Event Prep
            </button>
            <button type="button" onClick={() => navigate("/chatbox")}>
              Chatbox
            </button>
            {currentUser?.role === "admin" && (
              <button type="button" onClick={() => navigate("/admin/users")}>
                Users
              </button>
            )}
            {currentUser ? (
              <button
                type="button"
                onClick={() => {
                  authLogout();
                  navigate("/login");
                }}
              >
                Logout ({currentUser.name})
              </button>
            ) : (
              <button type="button" onClick={() => navigate("/login")}>
                Login
              </button>
            )}
          </div>
        </nav>
      )}

      <main
        className={isLanding ? "page-content page-content--landing" : "page-content"}
      >
        {renderPage()}
      </main>
    </div>
  );
}

export default App;