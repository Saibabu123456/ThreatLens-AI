import { useRef, useState } from "react";
import { toast } from "react-toastify";
import { scanFile } from "../api/scanService";
import { extractErrorMessage } from "../utils/errorHandler";
import Spinner from "../components/Spinner";
import RiskGauge from "../components/RiskGauge";

export default function ScanPage() {
  const [selectedFile, setSelectedFile] = useState(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isScanning, setIsScanning] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const inputRef = useRef(null);

  function handleFilePicked(file) {
    if (!file) return;
    setSelectedFile(file);
    setResult(null);
    setError("");
  }

  async function handleSubmit() {
    if (!selectedFile) {
      setError("Choose a file to scan first.");
      return;
    }

    setIsScanning(true);
    setError("");
    setResult(null);

    try {
      const data = await scanFile(selectedFile);
      setResult(data);
      if (data.alert_raised) {
        toast.error(`High-risk detection: ${data.ml_prediction.predicted_label}`);
      } else {
        toast.success("Scan complete.");
      }
    } catch (err) {
      const message = extractErrorMessage(err, "Scan failed. Please try again.");
      setError(message);
      toast.error(message);
    } finally {
      setIsScanning(false);
    }
  }

  return (
    <div>
      <div className="page-header">
        <h1>Scan File</h1>
        <p>Upload a file for hashing, static indicator scanning, and ML classification.</p>
      </div>

      {error ? <div className="error-banner" role="alert">{error}</div> : null}

      <div className="panel">
        <div
          className={`dropzone${isDragging ? " dragging" : ""}`}
          onClick={() => inputRef.current?.click()}
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            handleFilePicked(e.dataTransfer.files?.[0]);
          }}
        >
          {selectedFile ? (
            <span className="mono">{selectedFile.name}</span>
          ) : (
            "Drag a file here, or click to browse"
          )}
          <input
            ref={inputRef}
            type="file"
            hidden
            onChange={(e) => handleFilePicked(e.target.files?.[0])}
          />
        </div>

        <button
          type="button"
          className="btn btn-primary"
          style={{ marginTop: 16 }}
          onClick={handleSubmit}
          disabled={isScanning || !selectedFile}
        >
          {isScanning ? <Spinner label="Scanning..." /> : "Run Scan"}
        </button>
      </div>

      {result ? (
        <div className="panel">
          <h3 style={{ marginTop: 0 }}>Result — {result.filename}</h3>

          <RiskGauge
            score={result.risk_assessment.risk_score}
            label={result.risk_assessment.classification}
          />

          <div className="grid grid-cols-2" style={{ marginTop: 20 }}>
            <div>
              <div className="stat-card">
                <div className="stat-label">MD5</div>
                <div className="mono" style={{ marginTop: 6 }}>{result.md5}</div>
              </div>
            </div>
            <div>
              <div className="stat-card">
                <div className="stat-label">SHA-256</div>
                <div className="mono" style={{ marginTop: 6 }}>{result.sha256}</div>
              </div>
            </div>
          </div>

          <h4>Static Indicators</h4>
          <table className="table">
            <thead>
              <tr>
                <th>Indicator</th>
                <th>Found</th>
              </tr>
            </thead>
            <tbody>
              {result.indicators.map((hit) => (
                <tr key={hit.indicator}>
                  <td className="mono">{hit.indicator}</td>
                  <td>
                    {hit.found ? (
                      <span className="badge badge-danger">FOUND</span>
                    ) : (
                      <span className="badge badge-success">CLEAR</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <h4>ML Classification</h4>
          <p>
            Predicted: <strong>{result.ml_prediction.predicted_label}</strong> at{" "}
            {(result.ml_prediction.confidence * 100).toFixed(1)}% confidence.{" "}
            Recommended action: <strong>{result.ml_prediction.recommended_action}</strong>
          </p>
          <table className="table">
            <thead>
              <tr>
                <th>Class</th>
                <th>Probability</th>
              </tr>
            </thead>
            <tbody>
              {Object.entries(result.ml_prediction.class_probabilities).map(([label, prob]) => (
                <tr key={label}>
                  <td>{label}</td>
                  <td>{(prob * 100).toFixed(1)}%</td>
                </tr>
              ))}
            </tbody>
          </table>

          {result.alert_raised ? (
            <div className="error-banner" style={{ marginTop: 16 }}>
              High-risk alert raised and logged for this detection.
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
