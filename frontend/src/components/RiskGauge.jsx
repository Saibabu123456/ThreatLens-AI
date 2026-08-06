// Signature UI element: a segmented meter (green/amber/red zones matching
// the backend's 0-19 / 20-59 / 60-100 risk-score bands) with a marker at the
// current score, read out in mono type the way an analyst would expect from
// an instrument rather than a generic progress bar.
export default function RiskGauge({ score = 0, label }) {
  const clamped = Math.max(0, Math.min(100, score));
  return (
    <div className="risk-gauge">
      <div className="gauge-track">
        <div className="gauge-marker" style={{ left: `${clamped}%` }} />
      </div>
      <div className="gauge-readout">
        RISK {String(clamped).padStart(3, "0")}/100{label ? ` — ${label}` : ""}
      </div>
    </div>
  );
}
