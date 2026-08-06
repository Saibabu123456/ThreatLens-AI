import { useEffect, useState } from "react";
import { toast } from "react-toastify";
import { getLatestReport } from "../api/reportsService";
import { extractErrorMessage } from "../utils/errorHandler";
import Spinner from "../components/Spinner";
import StatCard from "../components/StatCard";

export default function ReportsPage() {
  const [report, setReport] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");

  function loadReport() {
    setIsLoading(true);
    setError("");
    getLatestReport()
      .then(setReport)
      .catch((err) => {
        const message = extractErrorMessage(err, "Could not load the incident report.");
        setError(message);
        toast.error(message);
      })
      .finally(() => setIsLoading(false));
  }

  useEffect(() => {
    loadReport();
  }, []);

  return (
    <div>
      <div className="page-header">
        <h1>Incident Report</h1>
        <p>Latest generated summary across all detections.</p>
      </div>

      <div style={{ display: "flex", justifyContent: "flex-end", marginBottom: 16 }}>
        <button type="button" className="btn btn-outline" onClick={loadReport} disabled={isLoading}>
          {isLoading ? <Spinner label="Refreshing..." /> : "Regenerate"}
        </button>
      </div>

      {error ? (
        <div className="error-banner" role="alert">{error}</div>
      ) : isLoading ? (
        <div className="panel">
          <Spinner label="Generating report..." />
        </div>
      ) : (
        <>
          <div className="grid grid-cols-3">
            <StatCard label="Total Scans" value={report.total_scans} />
            <StatCard label="Total Alerts" value={report.total_alerts} />
            <StatCard label="High-Risk Detections" value={report.high_risk_count} />
          </div>

          <div className="panel">
            <h3 style={{ marginTop: 0 }}>Summary</h3>
            <p>{report.summary_text}</p>
            {report.peak_detection_hour !== null && report.peak_detection_hour !== undefined ? (
              <p style={{ color: "var(--text-muted)" }}>
                Peak detection hour: {report.peak_detection_hour}:00
              </p>
            ) : null}
          </div>

          <div className="panel">
            <h3 style={{ marginTop: 0 }}>Classification Breakdown</h3>
            {Object.keys(report.classification_breakdown).length === 0 ? (
              <p style={{ color: "var(--text-muted)" }}>No classified detections yet.</p>
            ) : (
              <table className="table">
                <thead>
                  <tr>
                    <th>Classification</th>
                    <th>Count</th>
                  </tr>
                </thead>
                <tbody>
                  {Object.entries(report.classification_breakdown).map(([label, count]) => (
                    <tr key={label}>
                      <td>{label}</td>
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
