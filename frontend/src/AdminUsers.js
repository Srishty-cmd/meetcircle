import { useCallback, useEffect, useState } from "react";
import api from "./api/client";
import { useAuth } from "./context/AuthContext";

const ROLES = ["participant", "volunteer", "core", "admin"];

function AdminUsers({ onNavigateLogin }) {
  const { user } = useAuth();
  const [users, setUsers] = useState([]);
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState(null);
  const [savingId, setSavingId] = useState(null);

  const load = useCallback(() => {
    setLoading(true);
    api
      .get("/api/admin/users", { params: { search: search || undefined, role: roleFilter || undefined } })
      .then((res) => setUsers(res.data))
      .catch((err) =>
        setMessage({ type: "error", text: err.response?.data?.message || "Could not load users." })
      )
      .finally(() => setLoading(false));
  }, [search, roleFilter]);

  useEffect(() => {
    if (user?.role === "admin") load();
  }, [user, load]);

  const changeRole = async (id, role) => {
    setSavingId(id);
    setMessage(null);
    try {
      const res = await api.patch(`/api/admin/users/${id}/role`, { role });
      setUsers((prev) => prev.map((u) => (u._id === id ? { ...u, role: res.data.role } : u)));
      setMessage({ type: "success", text: `${res.data.name} is now ${res.data.role}.` });
    } catch (err) {
      setMessage({ type: "error", text: err.response?.data?.message || "Could not change role." });
    } finally {
      setSavingId(null);
    }
  };

  if (!user) {
    return (
      <section className="page-section narrow">
        <h2 className="page-title">Manage Users</h2>
        <div className="alert-error">
          Please log in as an admin.{" "}
          <button type="button" className="link-button" onClick={onNavigateLogin}>
            Go to Login
          </button>
        </div>
      </section>
    );
  }

  if (user.role !== "admin") {
    return (
      <section className="page-section narrow">
        <h2 className="page-title">Manage Users</h2>
        <div className="alert-error">Access denied. Only the admin can manage users.</div>
      </section>
    );
  }

  return (
    <section className="page-section">
      <h2 className="page-title">Manage Users</h2>
      <p className="page-subtitle">
        New accounts start as participants. Promote people to volunteer or core here.
      </p>
      <div style={{ display: "flex", gap: "10px", flexWrap: "wrap", marginBottom: "14px" }}>
        <input
          aria-label="Search users"
          placeholder="Search name or email"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          style={{ flex: "1 1 220px" }}
        />
        <select
          aria-label="Filter by role"
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value)}
        >
          <option value="">All roles</option>
          {ROLES.map((r) => (
            <option key={r} value={r}>
              {r}
            </option>
          ))}
        </select>
      </div>
      {message && <div className={`alert-${message.type}`} style={{ marginBottom: "14px" }}>{message.text}</div>}
      {loading ? (
        <div className="spinner"></div>
      ) : users.length === 0 ? (
        <p className="empty-text">No users match.</p>
      ) : (
        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead>
              <tr>
                <th style={{ textAlign: "left", padding: "8px" }}>Name</th>
                <th style={{ textAlign: "left", padding: "8px" }}>Email</th>
                <th style={{ textAlign: "left", padding: "8px" }}>Role</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u._id} style={{ borderTop: "1px solid #cbd5e1" }}>
                  <td style={{ padding: "8px" }}>{u.name}</td>
                  <td style={{ padding: "8px" }}>{u.email}</td>
                  <td style={{ padding: "8px" }}>
                    <select
                      aria-label={`Role for ${u.name}`}
                      value={u.role}
                      disabled={savingId === u._id || u._id === user.id}
                      onChange={(e) => changeRole(u._id, e.target.value)}
                    >
                      {ROLES.map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

export default AdminUsers;
