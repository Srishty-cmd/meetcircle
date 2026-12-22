import { NavLink, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { isStaff } from "../utils/format";
import NotificationBell from "./NotificationBell";

export default function Navbar({ darkMode, onToggleDark }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate("/login");
  };

  return (
    <nav className="top-navbar" aria-label="Main">
      <h2 className="navbar-brand">
        <button type="button" className="navbar-brand-btn" onClick={() => navigate("/home")}>
          MeetCircle
        </button>
      </h2>
      <div className="nav-actions">
        <NavLink to="/home">Home</NavLink>
        {user && <NavLink to="/my-events">My Events</NavLink>}
        {isStaff(user) && <NavLink to="/create">Create</NavLink>}
        {isStaff(user) && <NavLink to="/dashboard">Dashboard</NavLink>}
        {(isStaff(user) || user?.role === "volunteer") && <NavLink to="/event-prep">Event Prep</NavLink>}
        {user && <NavLink to="/chatbox">Chat</NavLink>}
        {user && <NotificationBell />}
        {user?.role === "admin" && <NavLink to="/admin/users">Users</NavLink>}
        <button type="button" onClick={onToggleDark}>
          {darkMode ? "☀️ Light" : "🌙 Dark"}
        </button>
        {user ? (
          <>
            <NavLink to="/profile">{user.name}</NavLink>
            <button type="button" onClick={handleLogout}>
              Logout
            </button>
          </>
        ) : (
          <NavLink to="/login">Login</NavLink>
        )}
      </div>
    </nav>
  );
}
