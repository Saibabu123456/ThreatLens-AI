import { useState } from "react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import Spinner from "../components/Spinner";

export default function LoginPage() {
  const { login, isAuthenticated, isLoading } = useAuth();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [formError, setFormError] = useState("");
  const navigate = useNavigate();
  const location = useLocation();

  if (isAuthenticated) {
    const redirectTo = location.state?.from?.pathname || "/dashboard";
    return <Navigate to={redirectTo} replace />;
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setFormError("");

    if (!username.trim() || !password.trim()) {
      setFormError("Username and password are required.");
      return;
    }

    const result = await login(username.trim(), password);
    if (result.success) {
      navigate(location.state?.from?.pathname || "/dashboard", { replace: true });
    } else {
      setFormError(result.message);
    }
  }

  return (
    <div
      style={{
        minHeight: "100vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <form onSubmit={handleSubmit} className="panel" style={{ width: 360 }}>
        <div className="page-header">
          <h1>Threat Console</h1>
          <p>Sign in to access the analysis platform.</p>
        </div>

        {formError ? <div className="error-banner" role="alert">{formError}</div> : null}

        <div className="field">
          <label htmlFor="username">Username</label>
          <input
            id="username"
            type="text"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            autoComplete="username"
            autoFocus
          />
        </div>

        <div className="field">
          <label htmlFor="password">Password</label>
          <input
            id="password"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
          />
        </div>

        <button type="submit" className="btn btn-primary btn-block" disabled={isLoading}>
          {isLoading ? <Spinner label="Signing in..." /> : "Sign in"}
        </button>

        <p style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 16 }}>
          Dev accounts: analyst/analyst123, soc/soc123, admin/admin123, researcher/researcher123
        </p>
      </form>
    </div>
  );
}
