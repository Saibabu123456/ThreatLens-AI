# Threat Analysis API

A FastAPI backend converted from a Colab-style malware triage notebook. Provides
authentication/RBAC, file hashing + static indicator scanning, a scikit-learn
ML classifier, detection logging, alerting, and reporting endpoints.

## 1. Install

```bash
python3 -m venv venv
source venv/bin/activate          # Windows: venv\Scripts\activate
pip install -r requirements.txt
```

## 2. Run

```bash
uvicorn main:app --host 0.0.0.0 --port 8000 --reload
```

- Swagger UI: http://localhost:8000/docs
- ReDoc: http://localhost:8000/redoc
- Health check: `GET /api/health`

The DecisionTreeClassifier trains automatically on startup using a bootstrap
synthetic dataset (`train_model()` in `main.py`). Once you have real labeled
detections, replace that function with a `joblib.load("model.pkl")` call and
retrain offline as your `DETECTION_LOGS` accumulate.

## 3. Default credentials (dev only — rotate before shipping)

| username   | password        | role              |
|------------|-----------------|-------------------|
| analyst    | analyst123      | Security Analyst  |
| soc        | soc123          | SOC Team          |
| admin      | admin123        | Administrator     |
| researcher | researcher123   | Researcher        |

## 4. Endpoints

| Method | Path                      | Auth / Permission     | Description |
|--------|---------------------------|------------------------|--------------|
| POST   | `/api/auth/login`         | none                   | Returns bearer token, role, permissions |
| POST   | `/api/auth/logout`        | any authenticated user | Invalidates the current token |
| POST   | `/api/scan`               | `scan_file`            | Upload a file → hashes, indicators, risk score, ML prediction |
| GET    | `/api/logs`                | `view_logs`            | All structured detection logs |
| GET    | `/api/alerts`              | `view_logs`            | High-risk alerts raised |
| GET    | `/api/reports/latest`     | `view_reports`         | Latest incident report + summary stats |
| GET    | `/api/dashboard/trends`   | `view_dashboard`       | Frequency-by-day, threat distribution, peak hours |
| GET    | `/api/health`             | none                   | Liveness/model-loaded check |

## 5. Example flow (curl)

```bash
# 1. Login
TOKEN=$(curl -s -X POST http://localhost:8000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"username":"analyst","password":"analyst123"}' | python3 -c "import sys,json;print(json.load(sys.stdin)['access_token'])")

# 2. Scan a file
curl -s -X POST http://localhost:8000/api/scan \
  -H "Authorization: Bearer $TOKEN" \
  -F "file=@/path/to/sample.exe" | python3 -m json.tool

# 3. Fetch logs
curl -s http://localhost:8000/api/logs -H "Authorization: Bearer $TOKEN" | python3 -m json.tool

# 4. Latest incident report
curl -s http://localhost:8000/api/reports/latest -H "Authorization: Bearer $TOKEN" | python3 -m json.tool

# 5. Trend data for dashboard
curl -s http://localhost:8000/api/dashboard/trends -H "Authorization: Bearer $TOKEN" | python3 -m json.tool
```

## 6. Notes for hardening before production

- **Auth**: Replace the in-memory `ACTIVE_TOKENS` dict with JWTs (`python-jose`)
  or a Redis-backed session store; tokens currently vanish on restart.
- **Users**: Move `USERS` into a real user table (Postgres) with per-user
  bcrypt hashes generated at account-creation time, not hardcoded.
- **CORS**: Set `allow_origins` to your actual frontend origin(s) instead of `"*"`.
- **Persistence**: `DETECTION_LOGS` and `ALERTS` are in-memory and reset on
  restart — wire them to a database (Postgres/Mongo) or at minimum an
  append-only JSONL file.
- **Model**: The classifier trains on synthetic bootstrap data at startup.
  As real, human-verified detections accumulate in your log store, retrain
  offline and load the persisted model (`joblib.dump/load`) instead.
- **Rate limiting / file-size limits**: A 25 MB upload cap is enforced; add
  request rate limiting (e.g. `slowapi`) if this is internet-facing.
- **Notifications**: `maybe_raise_alert()` has a clear hook point to wire up
  Slack/PagerDuty/SIEM/webhook delivery for high-confidence Trojan/Ransomware/Worm hits.
