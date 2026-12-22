import { useCallback, useEffect, useState } from "react";
import api from "../api/client";
import { useAuth } from "../context/AuthContext";
import { getErrorMessage } from "../utils/format";
import Alert from "../components/Alert";
import Spinner from "../components/Spinner";

const ROLES = ["participant", "volunteer", "core", "admin"];

export default function AdminUsersPage() {
  const { user } = useAuth();
  const [users, setUsers] = useState([]);
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState(null);
  const [savingId, setSavingId] = useState(null);

  const load = useCallback(() => {
    api
      .get("/api/admin/users", { params: { search: search || undefined, role: roleFilter || undefined } })
      .then((res) => setUsers(res.data))
      .catch((err) => setMessage({ type: "error", text: getErrorMessage(err, "Could not load users.") }))
      .finally(() => setLoading(false));
  }, [search, roleFilter]);

  useEffect(() => {
    const timer = setTimeout(load, 250);
    return () => clearTimeout(timer);
  }, [load]);

  const changeRole = async (id, role) => {
    setSavingId(id);
    setMessage(null);
    try {
      const res = await api.patch(`/api/admin/users/${id}/role`, { role });
      setUsers((prev) => prev.map((u) => (u._id === id ? { ...u, role: res.data.role } : u)));
      setMessage({ type: "success", text: `${res.data.name} is now ${res.data.role}.` });
    } catch (err) {
      setMessage({ type: "error", text: getErrorMessage(err, "Could not change the role.") });
    } finally {
      setSavingId(null);
    }
  };

  return (
    <section className="page-section">
      <h2 className="page-title">Manage Users</h2>
      <p className="page-subtitle">New accounts start as participants. Promote people to volunteer or core here.</p>
      <div className="toolbar">
        <input aria-label="Search users" placeholder="Search name or email" value={search} onChange={(e) => setSearch(e.target.value)} />
        <select aria-label="Filter by role" value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)}>
          <option value="">All roles</option>
          {ROLES.map((r) => (<option key={r} value={r}>{r}</option>))}
        </select>
      </div>
      <Alert type={message?.type}>{message?.text}</Alert>
      {loading ? (
        <Spinner />
      ) : users.length === 0 ? (
        <p className="empty-text">No users match.</p>
      ) : (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr><th>Name</th><th>Email</th><th>Role</th></tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u._id}>
                  <td>{u.name}</td>
                  <td>{u.email}</td>
                  <td>
                    <select aria-label={`Role for ${u.name}`} value={u.role}
                      disabled={savingId === u._id || u._id === user.id}
                      onChange={(e) => changeRole(u._id, e.target.value)}>
                      {ROLES.map((r) => (<option key={r} value={r}>{r}</option>))}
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
