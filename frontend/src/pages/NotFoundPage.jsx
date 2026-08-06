import { Link } from "react-router-dom";

export default function NotFoundPage() {
  return (
    <div style={{ padding: 60, textAlign: "center" }}>
      <h1>404</h1>
      <p style={{ color: "var(--text-muted)" }}>This page doesn't exist.</p>
      <Link to="/dashboard" className="btn btn-primary" style={{ marginTop: 16 }}>
        Back to dashboard
      </Link>
    </div>
  );
}
