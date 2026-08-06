import { Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

export default function UnauthorizedPage() {
  const { user } = useAuth();

  return (
    <div style={{ padding: 60, textAlign: "center" }}>
      <h1>403</h1>
      <p style={{ color: "var(--text-muted)" }}>
        Your role{user ? ` (${user.role})` : ""} doesn't have permission to view this page.
      </p>
      <Link to="/dashboard" className="btn btn-primary" style={{ marginTop: 16 }}>
        Back to dashboard
      </Link>
    </div>
  );
}
