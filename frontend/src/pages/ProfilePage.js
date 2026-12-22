import { useState } from "react";
import api from "../api/client";
import { useAuth } from "../context/AuthContext";
import { getErrorMessage } from "../utils/format";
import Alert from "../components/Alert";

const PASSWORD_RULE = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]{8,}$/;

export default function ProfilePage() {
  const { user } = useAuth();
  const [form, setForm] = useState({ currentPassword: "", newPassword: "" });
  const [message, setMessage] = useState(null);
  const [saving, setSaving] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setMessage(null);
    if (!PASSWORD_RULE.test(form.newPassword)) {
      setMessage({
        type: "error",
        text: "New password needs 8+ characters with an uppercase letter, a lowercase letter, a number and a special character (@$!%*?&).",
      });
      return;
    }
    setSaving(true);
    try {
      await api.put("/api/auth/password", form);
      setForm({ currentPassword: "", newPassword: "" });
      setMessage({ type: "success", text: "Password updated." });
    } catch (err) {
      setMessage({ type: "error", text: getErrorMessage(err, "Could not update the password.") });
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="page-section narrow">
      <h2 className="page-title">Profile</h2>
      <div className="detail-card" style={{ marginBottom: "20px" }}>
        <div className="detail-meta">
          <p><span>Name</span>{user.name}</p>
          <p><span>Email</span>{user.email}</p>
          <p><span>Role</span>{user.role}</p>
        </div>
      </div>

      <h3>Change password</h3>
      <form className="form-card" onSubmit={submit}>
        <label htmlFor="current">Current password</label>
        <input id="current" type="password" autoComplete="current-password" value={form.currentPassword}
          onChange={(e) => setForm({ ...form, currentPassword: e.target.value })} required />
        <label htmlFor="next">New password</label>
        <input id="next" type="password" autoComplete="new-password" value={form.newPassword}
          onChange={(e) => setForm({ ...form, newPassword: e.target.value })} required />
        <button type="submit" disabled={saving}>{saving ? "Saving..." : "Update password"}</button>
        <Alert type={message?.type}>{message?.text}</Alert>
      </form>
    </section>
  );
}
