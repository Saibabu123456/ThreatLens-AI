import { NavLink } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

const NAV_ITEMS = [
  { to: "/dashboard", label: "Dashboard", permission: "view_dashboard" },
  { to: "/scan", label: "Scan File", permission: "scan_file" },
  { to: "/logs", label: "Detection Logs", permission: "view_logs" },
  { to: "/alerts", label: "Alerts", permission: "view_logs" },
  { to: "/reports", label: "Incident Report", permission: "view_reports" },
];

export default function Navbar() {
  const { user, hasPermission, logout } = useAuth();

  return (
    <nav
      style={{
        width: 220,
        borderRight: "1px solid var(--border)",
        padding: "24px 16px",
        display: "flex",
        flexDirection: "column",
        gap: 4,
      }}
    >
      <div style={{ padding: "0 8px 20px" }}>
        <div style={{ fontFamily: "var(--font-display)", fontSize: 18 }}>
          Threat Console
        </div>
        {user ? (
          <div style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 4 }}>
            {user.username} &middot; {user.role}
          </div>
        ) : null}
      </div>

      {NAV_ITEMS.filter((item) => hasPermission(item.permission)).map((item) => (
        <NavLink
          key={item.to}
          to={item.to}
          style={({ isActive }) => ({
            padding: "10px 12px",
            borderRadius: 6,
            fontSize: 14,
            color: isActive ? "var(--accent)" : "var(--text)",
            background: isActive ? "var(--panel-alt)" : "transparent",
          })}
        >
          {item.label}
        </NavLink>
      ))}

      <button
        type="button"
        className="btn btn-outline"
        style={{ marginTop: 24 }}
        onClick={logout}
      >
        Log out
      </button>
    </nav>
  );
}
