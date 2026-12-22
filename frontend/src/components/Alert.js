// type is "success" or "error"
export default function Alert({ type = "error", children, style }) {
  if (!children) return null;
  return (
    <div className={`alert-${type}`} role={type === "error" ? "alert" : "status"} style={style}>
      {children}
    </div>
  );
}
