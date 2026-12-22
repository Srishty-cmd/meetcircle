import { Navigate, Route, Routes } from "react-router-dom";
import useTheme from "./hooks/useTheme";
import Layout from "./components/Layout";
import ProtectedRoute from "./components/ProtectedRoute";
import Landing from "./pages/Landing";
import HomePage from "./pages/HomePage";
import LoginPage from "./pages/LoginPage";
import EventDetailsPage from "./pages/EventDetailsPage";
import MyEventsPage from "./pages/MyEventsPage";
import EventFormPage from "./pages/EventFormPage";
import DashboardPage from "./pages/DashboardPage";
import ProfilePage from "./pages/ProfilePage";
import AdminUsersPage from "./pages/AdminUsersPage";
import EventPrepPage from "./pages/EventPrepPage";
import ChatPage from "./pages/ChatPage";
import NotFoundPage from "./pages/NotFoundPage";

const STAFF = ["core", "admin"];

function App() {
  const [darkMode, toggleDark] = useTheme();

  return (
    <Routes>
      <Route path="/" element={<Landing darkMode={darkMode} onToggleDark={toggleDark} />} />

      <Route element={<Layout darkMode={darkMode} onToggleDark={toggleDark} />}>
        <Route path="/home" element={<HomePage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<Navigate to="/login?mode=register" replace />} />
        <Route path="/events/:id" element={<EventDetailsPage />} />

        <Route path="/my-events" element={<ProtectedRoute><MyEventsPage /></ProtectedRoute>} />
        <Route path="/profile" element={<ProtectedRoute><ProfilePage /></ProtectedRoute>} />
        <Route path="/chatbox" element={<ProtectedRoute><ChatPage /></ProtectedRoute>} />

        <Route path="/create" element={<ProtectedRoute roles={STAFF}><EventFormPage /></ProtectedRoute>} />
        <Route path="/events/:id/edit" element={<ProtectedRoute roles={STAFF}><EventFormPage /></ProtectedRoute>} />
        <Route path="/dashboard" element={<ProtectedRoute roles={STAFF}><DashboardPage /></ProtectedRoute>} />
        <Route path="/event-prep" element={<ProtectedRoute roles={[...STAFF, "volunteer"]}><EventPrepPage /></ProtectedRoute>} />
        <Route path="/admin/users" element={<ProtectedRoute roles={["admin"]}><AdminUsersPage /></ProtectedRoute>} />

        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}

export default App;
