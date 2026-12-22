import { useEffect, useState } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import api from "../api/client";
import { useAuth } from "../context/AuthContext";
import { getErrorMessage } from "../utils/format";
import Alert from "../components/Alert";

const PASSWORD_RULE = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]{8,}$/;
const PASSWORD_HINT =
  "Password must be at least 8 characters long, include an uppercase letter, a lowercase letter, a number, and a special character (@$!%*?&).";

export default function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user, login } = useAuth();

  const mode = searchParams.get("mode") === "register" ? "register" : "login";
  const [form, setForm] = useState({ name: "", email: "", password: "" });
  const [message, setMessage] = useState(null);
  const [loading, setLoading] = useState(false);

  const redirectTo = location.state?.from || "/home";

  // Already signed in: nothing to do here.
  useEffect(() => {
    if (user) navigate(redirectTo, { replace: true });
  }, [user, navigate, redirectTo]);

  const update = (field) => (e) => setForm({ ...form, [field]: e.target.value });

  const switchMode = (next) => {
    setMessage(null);
    setSearchParams(next === "register" ? { mode: "register" } : {}, { replace: true });
  };

  const submit = async (e) => {
    e.preventDefault();
    setMessage(null);

    if (mode === "register" && !PASSWORD_RULE.test(form.password)) {
      setMessage({ type: "error", text: PASSWORD_HINT });
      return;
    }

    setLoading(true);
    try {
      if (mode === "login") {
        const res = await api.post("/api/auth/login", { email: form.email, password: form.password });
        login(res.data.token, res.data.user);
      } else {
        await api.post("/api/auth/register", form);
        setForm({ name: "", email: form.email, password: "" });
        switchMode("login");
        setMessage({ type: "success", text: "Registration successful. Please log in." });
      }
    } catch (err) {
      setMessage({ type: "error", text: getErrorMessage(err, mode === "login" ? "Login failed" : "Registration failed") });
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="page-section narrow">
      <p className="login-back">
        <button type="button" className="link-button" onClick={() => navigate("/")}>
          ← Back to MeetCircle
        </button>
      </p>
      <h2 className="page-title">{mode === "login" ? "Login" : "Register"}</h2>
      <form className="form-card" onSubmit={submit}>
        {mode === "register" && (
          <>
            <label htmlFor="name">Name</label>
            <input id="name" autoComplete="name" value={form.name} onChange={update("name")} required />
          </>
        )}
        <label htmlFor="email">Email</label>
        <input id="email" type="email" autoComplete="email" value={form.email} onChange={update("email")} required />
        <label htmlFor="password">Password</label>
        <input
          id="password"
          type="password"
          autoComplete={mode === "login" ? "current-password" : "new-password"}
          value={form.password}
          onChange={update("password")}
          required
        />
        {mode === "register" && (
          <small style={{ display: "block", marginBottom: "15px", color: "#64748b", fontSize: "0.85em" }}>
            {PASSWORD_HINT} New accounts start as participants; an admin can promote you to volunteer or core.
          </small>
        )}
        <button type="submit" disabled={loading}>
          {loading ? "Please wait..." : mode === "login" ? "Login" : "Register"}
        </button>
        <Alert type={message?.type}>{message?.text}</Alert>
        <p className="page-subtitle">
          {mode === "login" ? "Don't have an account? " : "Already have an account? "}
          <button type="button" className="link-button" onClick={() => switchMode(mode === "login" ? "register" : "login")}>
            {mode === "login" ? "Register" : "Login"}
          </button>
        </p>
      </form>
    </section>
  );
}
