import axios from "axios";

/**
 * Dev: talks to the backend on port 5000 of the same host (override with REACT_APP_API_BASE).
 * Production build: same origin unless REACT_APP_API_BASE points at a deployed API.
 */
export const API_BASE =
  process.env.NODE_ENV === "development"
    ? process.env.REACT_APP_API_BASE ?? `http://${window.location.hostname}:5000`
    : process.env.REACT_APP_API_BASE ?? "";

export const AUTH_EXPIRED_EVENT = "meetcircle:auth-expired";

export function getStoredToken() {
  const t = localStorage.getItem("token");
  if (!t || t === "null" || t === "undefined") return null;
  return t;
}

const api = axios.create({ baseURL: API_BASE });

api.interceptors.request.use((config) => {
  const token = getStoredToken();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// A 401 on a request that carried a token means the token is expired or invalid.
// Login and register also return 401/400 for bad input, so they are skipped.
api.interceptors.response.use(
  (response) => response,
  (error) => {
    const url = error.config?.url || "";
    const isAuthForm = url.includes("/api/auth/login") || url.includes("/api/auth/register");
    if (error.response?.status === 401 && !isAuthForm && getStoredToken()) {
      window.dispatchEvent(new Event(AUTH_EXPIRED_EVENT));
    }
    return Promise.reject(error);
  }
);

export default api;
