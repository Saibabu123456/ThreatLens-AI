import { useEffect, useState } from "react";
import { toast } from "react-toastify";
import { getLogs } from "../api/logsService";
import { extractErrorMessage } from "../utils/errorHandler";
import Spinner from "../components/Spinner";

export default function LogsPage() {
  const [logs, setLogs] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");

  function loadLogs() {
    setIsLoading(true);
    setError("");
    getLogs()
      .then(setLogs)
      .catch((err) => {
        const message = extractErrorMessage(err, "Could not load detection logs.");
        setError(message);
        toast.error(message);
      })
      .finally(() => setIsLoading(false));
  }

  useEffect(() => {
    loadLogs();
  }, []);

  return (
    <div>
      <div className="page-header">
        <h1>Detection Logs</h1>
        <p>Structured log of every scan performed on this system.</p>
      </div>

      <div className="panel">
        <div style={{ display: "flex", justifyContent: "flex-end", marginBottom: 16 }}>
          <button type="button" className="btn btn-outline" onClick={loadLogs} disabled={isLoading}>
            {isLoading ? <Spinner label="Refreshing..." /> : "Refresh"}
          </button>
        </div>

        {error ? (
          <div className="error-banner" role="alert">{error}</div>
        ) : isLoading ? (
          <Spinner label="Loading logs..." />
        ) : logs.length === 0 ? (
          <p style={{ color: "var(--text-muted)" }}>No detections logged yet.</p>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>Timestamp</th>
                <th>Filename</th>
                <th>Classification</th>
                <th>Confidence</th>
                <th>Action</th>
                <th>Analyst</th>
              </tr>
            </thead>
            <tbody>
              {logs.map((entry) => (
                <tr key={entry.scan_id}>
                  <td className="mono">{new Date(entry.timestamp).toLocaleString()}</td>
                  <td>{entry.filename}</td>
                  <td>{entry.classification}</td>
                  <td>{(entry.confidence * 100).toFixed(1)}%</td>
                  <td>{entry.action}</td>
                  <td>{entry.analyst}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
