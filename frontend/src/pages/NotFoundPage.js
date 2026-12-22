import { Link } from "react-router-dom";

export default function NotFoundPage() {
  return (
    <section className="page-section narrow">
      <h2 className="page-title">Page not found</h2>
      <p className="page-subtitle">That address does not exist. <Link to="/home">Go to events</Link>.</p>
    </section>
  );
}
