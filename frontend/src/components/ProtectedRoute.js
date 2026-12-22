import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

// Wrap a page: <ProtectedRoute roles={["core", "admin"]}><Page /></ProtectedRoute>
// No roles means any signed-in user. Visitors go to /login and come back afterwards.
export default function ProtectedRoute({ roles, children }) {
  const { user } = useAuth();
  const location = useLocation();

  if (!user) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }

  if (roles && !roles.includes(user.role)) {
    return (
      <section className="page-section narrow">
        <h2 className="page-title">Access denied</h2>
        <div className="alert-error">
          Your role ({user.role}) cannot open this page.
        </div>
      </section>
    );
  }

  return children;
}
