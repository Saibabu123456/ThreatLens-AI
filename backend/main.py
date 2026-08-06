"""
Threat Analysis & Malware Triage API
=====================================
Production-oriented FastAPI backend converted from a Colab-style
security/threat-analysis notebook.

Run with:
    uvicorn main:app --host 0.0.0.0 --port 8000 --reload

See README.md for full setup instructions.
"""

from __future__ import annotations

import hashlib
import math
import os
import secrets
import statistics
from collections import Counter, defaultdict
from datetime import datetime, timezone
from typing import Dict, List, Optional

import numpy as np
from fastapi import Depends, FastAPI, File, HTTPException, Security, UploadFile, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from passlib.context import CryptContext
from pydantic import BaseModel, Field
from sklearn.tree import DecisionTreeClassifier

# ---------------------------------------------------------------------------
# App setup
# ---------------------------------------------------------------------------

app = FastAPI(
    title="Threat Analysis API",
    description="Malware triage: hashing, static indicators, ML classification, alerting & reporting.",
    version="1.0.0",
)

# CORS: the frontend authenticates with a Bearer token (Authorization header),
# not cookies, so allow_credentials is left False — the wildcard-origin +
# credentials=True combination used previously is rejected by browsers anyway
# (the CORS spec forbids "*" alongside credentialed requests). Origins are
# read from CORS_ORIGINS (comma-separated) so dev/staging/prod can each set
# their own frontend URL(s) without touching code.
_cors_origins_env = os.getenv(
    "CORS_ORIGINS",
    "http://localhost:5173,http://127.0.0.1:5173,http://localhost:3000",
)
CORS_ORIGINS = [origin.strip() for origin in _cors_origins_env.split(",") if origin.strip()]

app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")
bearer_scheme = HTTPBearer(auto_error=False)

# ---------------------------------------------------------------------------
# In-memory "databases" (swap for real persistence — Postgres/Redis — in prod)
# ---------------------------------------------------------------------------

# username -> {password_hash, role}
# Default passwords are for local/dev use ONLY. Rotate & load from a secrets
# manager / env vars before deploying.
USERS: Dict[str, Dict[str, str]] = {
    "analyst": {
        "password_hash": pwd_context.hash("analyst123"),
        "role": "Security Analyst",
    },
    "soc": {
        "password_hash": pwd_context.hash("soc123"),
        "role": "SOC Team",
    },
    "admin": {
        "password_hash": pwd_context.hash("admin123"),
        "role": "Administrator",
    },
    "researcher": {
        "password_hash": pwd_context.hash("researcher123"),
        "role": "Researcher",
    },
}

ROLE_PERMISSIONS: Dict[str, List[str]] = {
    "Security Analyst": ["scan_file", "view_logs", "view_reports", "view_dashboard"],
    "SOC Team": ["scan_file", "view_logs", "view_dashboard"],
    "Administrator": [
        "scan_file",
        "view_logs",
        "view_reports",
        "view_dashboard",
        "manage_users",
    ],
    "Researcher": ["scan_file", "view_dashboard"],
}

# token -> username   (opaque bearer tokens; swap for JWT if you need statelessness)
ACTIVE_TOKENS: Dict[str, str] = {}

# Structured detection logs
DETECTION_LOGS: List[dict] = []

# High-risk alerts raised by the pipeline
ALERTS: List[dict] = []

SUSPICIOUS_INDICATORS = ["http://", "https://", "powershell", "invoke-webrequest"]

LABELS = ["Benign", "Trojan", "Ransomware", "Worm"]


# ---------------------------------------------------------------------------
# Pydantic schemas
# ---------------------------------------------------------------------------

class LoginRequest(BaseModel):
    username: str = Field(..., min_length=1, examples=["analyst"])
    password: str = Field(..., min_length=1, examples=["analyst123"])


class LoginResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    username: str
    role: str
    permissions: List[str]


class IndicatorHit(BaseModel):
    indicator: str
    found: bool


class RiskAssessment(BaseModel):
    risk_score: int
    classification: str
    recommended_action: str


class MLPrediction(BaseModel):
    predicted_label: str
    confidence: float
    class_probabilities: Dict[str, float]
    recommended_action: str


class ScanResponse(BaseModel):
    scan_id: str
    filename: str
    file_size: int
    md5: str
    sha256: str
    indicators: List[IndicatorHit]
    suspicious_string_count: int
    hash_entropy: float
    risk_assessment: RiskAssessment
    ml_prediction: MLPrediction
    alert_raised: bool
    timestamp: str


class LogEntry(BaseModel):
    scan_id: str
    timestamp: str
    filename: str
    classification: str
    confidence: float
    action: str
    analyst: str


class IncidentReportResponse(BaseModel):
    generated_at: str
    total_scans: int
    total_alerts: int
    classification_breakdown: Dict[str, int]
    high_risk_count: int
    peak_detection_hour: Optional[int]
    summary_text: str


class TrendsResponse(BaseModel):
    generated_at: str
    malware_frequency_by_day: Dict[str, int]
    threat_distribution: Dict[str, int]
    peak_hours: Dict[str, int]
    total_detections: int


# ---------------------------------------------------------------------------
# Auth helpers
# ---------------------------------------------------------------------------

def authenticate(username: str, password: str) -> Optional[dict]:
    user = USERS.get(username)
    if not user:
        return None
    if not pwd_context.verify(password, user["password_hash"]):
        return None
    return user


def get_current_user(
    credentials: Optional[HTTPAuthorizationCredentials] = Security(bearer_scheme),
) -> Dict[str, str]:
    if credentials is None or not credentials.credentials:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing bearer token",
            headers={"WWW-Authenticate": "Bearer"},
        )
    token = credentials.credentials
    username = ACTIVE_TOKENS.get(token)
    if username is None or username not in USERS:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired token",
            headers={"WWW-Authenticate": "Bearer"},
        )
    user = USERS[username]
    return {"username": username, "role": user["role"]}


def require_permission(action: str):
    def _checker(user: Dict[str, str] = Depends(get_current_user)) -> Dict[str, str]:
        allowed = ROLE_PERMISSIONS.get(user["role"], [])
        if action not in allowed:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Role '{user['role']}' lacks permission '{action}'",
            )
        return user

    return _checker


# ---------------------------------------------------------------------------
# File analysis helpers
# ---------------------------------------------------------------------------

def compute_hashes(content: bytes) -> Dict[str, str]:
    return {
        "md5": hashlib.md5(content).hexdigest(),
        "sha256": hashlib.sha256(content).hexdigest(),
    }


def shannon_entropy(data: bytes) -> float:
    if not data:
        return 0.0
    counts = Counter(data)
    length = len(data)
    return -sum((c / length) * math.log2(c / length) for c in counts.values())


def scan_indicators(content: bytes) -> List[IndicatorHit]:
    text = content.decode("utf-8", errors="ignore").lower()
    hits = []
    for indicator in SUSPICIOUS_INDICATORS:
        hits.append(IndicatorHit(indicator=indicator, found=indicator in text))
    return hits


def calculate_risk_score(indicator_hits: List[IndicatorHit]) -> RiskAssessment:
    found_count = sum(1 for hit in indicator_hits if hit.found)
    score = min(found_count * 20, 100)

    if score >= 60:
        classification = "Potential Trojan Malware"
        recommended_action = "Quarantine immediately and escalate to Security Analyst"
    elif score >= 20:
        classification = "Suspicious File"
        recommended_action = "Flag for manual review"
    else:
        classification = "Low Risk File"
        recommended_action = "No action required"

    return RiskAssessment(
        risk_score=score,
        classification=classification,
        recommended_action=recommended_action,
    )


def extract_ml_features(content: bytes, suspicious_count: int) -> List[float]:
    file_size = len(content)
    entropy = shannon_entropy(content)
    return [float(file_size), float(suspicious_count), float(entropy)]


def ml_action_for_confidence(confidence: float) -> str:
    if confidence >= 0.80:
        return "Escalate to Security Analyst"
    elif confidence >= 0.50:
        return "Needs Review"
    return "Low Risk"


# ---------------------------------------------------------------------------
# ML model: trained on synthetic-but-representative data at startup.
# Swap `train_model()` for a joblib.load(...) of a real pre-trained model
# once you have labeled production data.
# ---------------------------------------------------------------------------

MODEL: Optional[DecisionTreeClassifier] = None


def _synthetic_training_data(rng: np.random.Generator, n_per_class: int = 120):
    """
    Generates plausible feature distributions per class:
      features = [file_size, suspicious_strings, hash_entropy]
    This is a bootstrap dataset for cold-start inference only — replace with
    real labeled detections as they accumulate (see DETECTION_LOGS).
    """
    X, y = [], []

    # Benign: low indicator hits, moderate entropy, wide size range
    for _ in range(n_per_class):
        X.append([
            rng.uniform(1_000, 5_000_000),
            rng.integers(0, 2),
            rng.uniform(3.0, 5.5),
        ])
        y.append("Benign")

    # Trojan: several indicators, elevated/obfuscated entropy
    for _ in range(n_per_class):
        X.append([
            rng.uniform(10_000, 2_000_000),
            rng.integers(2, 5),
            rng.uniform(5.5, 7.2),
        ])
        y.append("Trojan")

    # Ransomware: near-maximal entropy (encryption routines), fewer plaintext indicators
    for _ in range(n_per_class):
        X.append([
            rng.uniform(50_000, 10_000_000),
            rng.integers(1, 4),
            rng.uniform(7.2, 8.0),
        ])
        y.append("Ransomware")

    # Worm: network/script indicators, small-to-moderate size, moderate entropy
    for _ in range(n_per_class):
        X.append([
            rng.uniform(1_000, 300_000),
            rng.integers(2, 5),
            rng.uniform(4.0, 6.2),
        ])
        y.append("Worm")

    return np.array(X), np.array(y)


def train_model() -> DecisionTreeClassifier:
    rng = np.random.default_rng(seed=42)
    X, y = _synthetic_training_data(rng)
    clf = DecisionTreeClassifier(max_depth=6, random_state=42)
    clf.fit(X, y)
    return clf


@app.on_event("startup")
def on_startup() -> None:
    global MODEL
    MODEL = train_model()


# ---------------------------------------------------------------------------
# Logging / alerting / reporting helpers
# ---------------------------------------------------------------------------

def log_detection(entry: dict) -> None:
    DETECTION_LOGS.append(entry)


def maybe_raise_alert(entry: dict) -> bool:
    high_risk_labels = {"Trojan", "Ransomware", "Worm"}
    if entry["classification"] in high_risk_labels and entry["confidence"] >= 0.80:
        alert = {
            "alert_id": secrets.token_hex(8),
            "timestamp": entry["timestamp"],
            "filename": entry["filename"],
            "classification": entry["classification"],
            "confidence": entry["confidence"],
            "message": (
                f"HIGH-RISK DETECTION: '{entry['filename']}' classified as "
                f"{entry['classification']} with {entry['confidence']*100:.1f}% confidence."
            ),
        }
        ALERTS.append(alert)
        # Hook point: send to Slack/PagerDuty/SIEM/webhook here.
        return True
    return False


def build_incident_report() -> IncidentReportResponse:
    breakdown: Dict[str, int] = defaultdict(int)
    hours: List[int] = []

    for entry in DETECTION_LOGS:
        breakdown[entry["classification"]] += 1
        ts = datetime.fromisoformat(entry["timestamp"])
        hours.append(ts.hour)

    high_risk_count = sum(
        1 for e in DETECTION_LOGS if e["classification"] in {"Trojan", "Ransomware", "Worm"}
    )

    peak_hour: Optional[int] = None
    if hours:
        peak_hour = statistics.mode(hours)

    summary = (
        f"{len(DETECTION_LOGS)} file(s) analyzed. {high_risk_count} high-risk "
        f"detection(s). {len(ALERTS)} alert(s) raised."
    )
    if peak_hour is not None:
        summary += f" Peak detection activity around hour {peak_hour}:00."

    return IncidentReportResponse(
        generated_at=datetime.now(timezone.utc).isoformat(),
        total_scans=len(DETECTION_LOGS),
        total_alerts=len(ALERTS),
        classification_breakdown=dict(breakdown),
        high_risk_count=high_risk_count,
        peak_detection_hour=peak_hour,
        summary_text=summary,
    )


def build_trends() -> TrendsResponse:
    by_day: Dict[str, int] = defaultdict(int)
    by_hour: Dict[str, int] = defaultdict(int)
    distribution: Dict[str, int] = defaultdict(int)

    for entry in DETECTION_LOGS:
        ts = datetime.fromisoformat(entry["timestamp"])
        by_day[ts.strftime("%Y-%m-%d")] += 1
        by_hour[str(ts.hour)] += 1
        distribution[entry["classification"]] += 1

    return TrendsResponse(
        generated_at=datetime.now(timezone.utc).isoformat(),
        malware_frequency_by_day=dict(by_day),
        threat_distribution=dict(distribution),
        peak_hours=dict(by_hour),
        total_detections=len(DETECTION_LOGS),
    )


# ---------------------------------------------------------------------------
# Routes
# ---------------------------------------------------------------------------

@app.post("/api/auth/login", response_model=LoginResponse, tags=["auth"])
def login(payload: LoginRequest):
    user = authenticate(payload.username, payload.password)
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid username or password",
        )

    token = secrets.token_hex(32)
    ACTIVE_TOKENS[token] = payload.username

    return LoginResponse(
        access_token=token,
        username=payload.username,
        role=user["role"],
        permissions=ROLE_PERMISSIONS.get(user["role"], []),
    )


@app.post("/api/auth/logout", tags=["auth"])
def logout(user: Dict[str, str] = Depends(get_current_user),
           credentials: HTTPAuthorizationCredentials = Security(bearer_scheme)):
    ACTIVE_TOKENS.pop(credentials.credentials, None)
    return {"detail": "Logged out"}


@app.post("/api/scan", response_model=ScanResponse, tags=["scan"])
async def scan_file(
    file: UploadFile = File(...),
    user: Dict[str, str] = Depends(require_permission("scan_file")),
):
    if MODEL is None:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Model not yet initialized",
        )

    content = await file.read()
    if not content:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Uploaded file is empty",
        )

    # Optional: enforce a sane upload size limit (e.g. 25 MB) for API hygiene
    max_bytes = 25 * 1024 * 1024
    if len(content) > max_bytes:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="File exceeds maximum allowed size (25 MB)",
        )

    hashes = compute_hashes(content)
    indicator_hits = scan_indicators(content)
    suspicious_count = sum(1 for h in indicator_hits if h.found)
    entropy = shannon_entropy(content)

    risk = calculate_risk_score(indicator_hits)

    features = extract_ml_features(content, suspicious_count)
    probabilities = MODEL.predict_proba([features])[0]
    class_labels = list(MODEL.classes_)
    prob_map = {label: float(p) for label, p in zip(class_labels, probabilities)}
    predicted_label = class_labels[int(np.argmax(probabilities))]
    confidence = float(max(probabilities))
    ml_action = ml_action_for_confidence(confidence)

    scan_id = secrets.token_hex(8)
    timestamp = datetime.now(timezone.utc).isoformat()

    log_entry = {
        "scan_id": scan_id,
        "timestamp": timestamp,
        "filename": file.filename,
        "classification": predicted_label,
        "confidence": confidence,
        "action": ml_action,
        "analyst": user["username"],
    }
    log_detection(log_entry)
    alert_raised = maybe_raise_alert(log_entry)

    return ScanResponse(
        scan_id=scan_id,
        filename=file.filename,
        file_size=len(content),
        md5=hashes["md5"],
        sha256=hashes["sha256"],
        indicators=indicator_hits,
        suspicious_string_count=suspicious_count,
        hash_entropy=round(entropy, 4),
        risk_assessment=risk,
        ml_prediction=MLPrediction(
            predicted_label=predicted_label,
            confidence=round(confidence, 4),
            class_probabilities={k: round(v, 4) for k, v in prob_map.items()},
            recommended_action=ml_action,
        ),
        alert_raised=alert_raised,
        timestamp=timestamp,
    )


@app.get("/api/logs", response_model=List[LogEntry], tags=["logs"])
def get_logs(user: Dict[str, str] = Depends(require_permission("view_logs"))):
    return DETECTION_LOGS


@app.get("/api/alerts", tags=["logs"])
def get_alerts(user: Dict[str, str] = Depends(require_permission("view_logs"))):
    return ALERTS


@app.get("/api/reports/latest", response_model=IncidentReportResponse, tags=["reports"])
def get_latest_report(user: Dict[str, str] = Depends(require_permission("view_reports"))):
    return build_incident_report()


@app.get("/api/dashboard/trends", response_model=TrendsResponse, tags=["dashboard"])
def get_trends(user: Dict[str, str] = Depends(require_permission("view_dashboard"))):
    return build_trends()


@app.get("/api/health", tags=["meta"])
def health_check():
    return {"status": "ok", "model_loaded": MODEL is not None}
