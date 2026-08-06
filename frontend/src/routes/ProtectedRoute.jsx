import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

/**
 * Wraps a set of routes so they require:
 *  - an authenticated session (redirects to /login otherwise), and
 *  - optionally, a specific backend permission string (redirects to
 *    /unauthorized if the logged-in role doesn't have it).
 *
 * Usage in the router:
 *   <Route element={<ProtectedRoute requiredPermission="view_logs" />}>
 *     <Route path="/logs" element={<LogsPage />} />
 *   </Route>
 */
export default function ProtectedRoute({ requiredPermission }) {
  const { isAuthenticated, hasPermission } = useAuth();
  const location = useLocation();

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (requiredPermission && !hasPermission(requiredPermission)) {
    return <Navigate to="/unauthorized" replace />;
  }

  return <Outlet />;
}
