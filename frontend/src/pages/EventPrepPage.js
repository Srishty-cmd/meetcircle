import { useNavigate } from "react-router-dom";
import { API_BASE, getStoredToken } from "../api/client";
import { useAuth } from "../context/AuthContext";
import { getErrorMessage } from "../utils/format";
import EventPrep from "./EventPrep";

// Thin wrapper; the AI prep screen itself is reworked in Phase 6.
export default function EventPrepPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  return (
    <EventPrep
      apiBase={API_BASE}
      getToken={getStoredToken}
      getErrorMessage={getErrorMessage}
      currentUser={user}
      onNavigateLogin={() => navigate("/login")}
    />
  );
}
