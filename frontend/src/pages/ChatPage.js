import { useNavigate } from "react-router-dom";
import { API_BASE, getStoredToken } from "../api/client";
import { useAuth } from "../context/AuthContext";
import { getErrorMessage } from "../utils/format";
import Groups from "./Groups";

// Thin wrapper; the chat screen itself is secured and reworked in Phase 5.
export default function ChatPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  return (
    <Groups
      apiBase={API_BASE}
      getToken={getStoredToken}
      getErrorMessage={getErrorMessage}
      currentUser={user}
      onNavigateLogin={() => navigate("/login")}
    />
  );
}
