import { useEffect, useState } from "react";
import { toast } from "react-toastify";
import { getTrends } from "../api/dashboardService";
import { extractErrorMessage } from "../utils/errorHandler";
import Spinner from "../components/Spinner";
import StatCard from "../components/StatCard";

export default function DashboardPage() {
  const [trends, setTrends] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let isMounted = true;
    setIsLoading(true);
    setError("");

    getTrends()
      .then((data) => {
        if (isMounted) setTrends(data);
      })
      .catch((err) => {
        const message = extractErrorMessage(err, "Could not load dashboard trends.");
        if (isMounted) setError(message);
        toast.error(message);
      })
      .finally(() => {
        if (isMounted) setIsLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, []);

  return (
    <div>
      <div className="page-header">
        <h1>Dashboard</h1>
        <p>Detection frequency and threat distribution across all scans.</p>
      </div>

      {isLoading ? (
        <div className="panel">
          <Spinner label="Loading trends..." />
        </div>
      ) : error ? (
        <div className="error-banner" role="alert">{error}</div>
      ) : (
        <>
          <div className="grid grid-cols-3">
            <StatCard label="Total Detections" value={trends.total_detections} />
            <StatCard
              label="Threat Types Seen"
              value={Object.keys(trends.threat_distribution).length}
            />
            <StatCard
              label="Days With Activity"
              value={Object.keys(trends.malware_frequency_by_day).length}
            />
          </div>

          <div className="panel">
            <h3 style={{ marginTop: 0 }}>Threat Distribution</h3>
            {Object.keys(trends.threat_distribution).length === 0 ? (
              <p style={{ color: "var(--text-muted)" }}>
                No detections yet. Run a scan to populate this view.
              </p>
            ) : (
              <table className="table">
                <thead>
                  <tr>
                    <th>Classification</th>
                    <th>Count</th>
                  </tr>
                </thead>
                <tbody>
                  {Object.entries(trends.threat_distribution).map(([label, count]) => (
                    <tr key={label}>
                      <td>{label}</td>
                      <td>{count}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          <div className="panel">
            <h3 style={{ marginTop: 0 }}>Detections by Day</h3>
            {Object.keys(trends.malware_frequency_by_day).length === 0 ? (
              <p style={{ color: "var(--text-muted)" }}>No history yet.</p>
            ) : (
              <table className="table">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Count</th>
                  </tr>
                </thead>
                <tbody>
                  {Object.entries(trends.malware_frequency_by_day).map(([day, count]) => (
                    <tr key={day}>
                      <td className="mono">{day}</td>
                      <td>{count}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </>
      )}
    </div>
  );
}
