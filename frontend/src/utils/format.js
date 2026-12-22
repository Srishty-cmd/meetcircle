export function formatEventDate(val) {
  if (!val) return "—";
  const d = new Date(val);
  return Number.isNaN(d.getTime())
    ? String(val)
    : d.toLocaleDateString(undefined, { dateStyle: "medium" });
}

export function toDateInputValue(val) {
  if (!val) return "";
  const d = new Date(val);
  return Number.isNaN(d.getTime()) ? "" : d.toISOString().slice(0, 10);
}

export function getErrorMessage(err, fallbackMessage) {
  if (err?.response?.data?.message) return err.response.data.message;
  if (err?.message) return err.message;
  return fallbackMessage;
}

export function isStaff(user) {
  return ["core", "admin"].includes(user?.role);
}
