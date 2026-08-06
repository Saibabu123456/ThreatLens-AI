import { useEffect, useState } from "react";
import { toast } from "react-toastify";
import { getAlerts } from "../api/logsService";
import { extractErrorMessage } from "../utils/errorHandler";
import Spinner from "../components/Spinner";

export default function AlertsPage() {
  const [alerts, setAlerts] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");

  function loadAlerts() {
    setIsLoading(true);
    setError("");
    getAlerts()
      .then(setAlerts)
      .catch((err) => {
        const message = extractErrorMessage(err, "Could not load alerts.");
        setError(message);
        toast.error(message);
      })
      .finally(() => setIsLoading(false));
  }

  useEffect(() => {
    loadAlerts();
  }, []);

  return (
    <div>
      <div className="page-header">
        <h1>Alerts</h1>
        <p>High-confidence Trojan / Ransomware / Worm detections (&ge;80% confidence).</p>
      </div>

      <div className="panel">
        <div style={{ display: "flex", justifyContent: "flex-end", marginBottom: 16 }}>
          <button type="button" className="btn btn-outline" onClick={loadAlerts} disabled={isLoading}>
            {isLoading ? <Spinner label="Refreshing..." /> : "Refresh"}
          </button>
        </div>

        {error ? (
          <div className="error-banner" role="alert">{error}</div>
        ) : isLoading ? (
          <Spinner label="Loading alerts..." />
        ) : alerts.length === 0 ? (
          <p style={{ color: "var(--text-muted)" }}>No high-risk alerts raised yet.</p>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            {alerts.map((alert) => (
              <div key={alert.alert_id} className="stat-card">
                <div style={{ display: "flex", justifyContent: "space-between" }}>
                  <span className="badge badge-danger">{alert.classification}</span>
                  <span className="mono" style={{ color: "var(--text-muted)" }}>
                    {new Date(alert.timestamp).toLocaleString()}
                  </span>
                </div>
                <p style={{ marginBottom: 0, marginTop: 10 }}>{alert.message}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
