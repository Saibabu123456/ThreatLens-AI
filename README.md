# Threat Analysis Platform

Full-stack app: a FastAPI malware-triage backend (hashing, static indicator
scanning, ML classification, alerting, reporting) plus a React frontend
that consumes every endpoint it exposes.

```
project/
├── backend/                 FastAPI app (unchanged business logic; CORS fixed)
│   ├── main.py
│   ├── requirements.txt
│   ├── .env.example
│   ├── Dockerfile
│   └── README.md            backend-specific details
├── frontend/                React (Vite) SPA
│   ├── src/
│   │   ├── api/             one service file per endpoint group
│   │   ├── context/         AuthContext (JWT + permissions)
│   │   ├── routes/          ProtectedRoute (auth + RBAC guard)
│   │   ├── components/      Navbar, Spinner, RiskGauge, StatCard
│   │   └── pages/           Login, Dashboard, Scan, Logs, Alerts, Reports...
│   ├── Dockerfile            multi-stage build, served by nginx
│   ├── nginx.conf             SPA fallback + reverse proxy to backend
│   └── .env.example
├── docker-compose.yml        runs both together
├── postman/                  collection + environment, every endpoint covered
└── docs/
    ├── TESTING_CHECKLIST.md
    ├── PRODUCTION_BUILD.md
    ├── DEPLOYMENT_GITHUB.md
    ├── DEPLOYMENT_AWS.md
    └── DEPLOYMENT_AZURE.md
```

## Endpoint → Frontend map

| Endpoint | Method | Frontend service | Used by |
|---|---|---|---|
| `/api/auth/login` | POST | `api/authService.js` | `LoginPage` |
| `/api/auth/logout` | POST | `api/authService.js` | `Navbar` (Log out button) |
| `/api/scan` | POST | `api/scanService.js` | `ScanPage` |
| `/api/logs` | GET | `api/logsService.js` | `LogsPage` |
| `/api/alerts` | GET | `api/logsService.js` | `AlertsPage` |
| `/api/reports/latest` | GET | `api/reportsService.js` | `ReportsPage` |
| `/api/dashboard/trends` | GET | `api/dashboardService.js` | `DashboardPage` |
| `/api/health` | GET | `api/dashboardService.js` | (available; not wired to a page — hook it into a status indicator if you want one) |

## Run it locally (no Docker)

**Backend:**
```bash
cd backend
python3 -m venv venv && source venv/bin/activate
pip install -r requirements.txt
uvicorn main:app --reload
# http://localhost:8000/docs
```

**Frontend** (separate terminal):
```bash
cd frontend
cp .env.example .env
npm install
npm run dev
# http://localhost:5173
```

Log in with one of the seeded accounts (see `backend/README.md`), e.g.
`analyst` / `analyst123`.

## Run it with Docker

```bash
docker compose up --build
# Frontend: http://localhost:8080  (proxies /api/* to the backend — no CORS issues)
# Backend:  http://localhost:8000
```

## What changed in the backend vs. your original file

**Nothing in the detection/auth/ML/reporting logic.** The only edit was the
CORS middleware block: it now reads allowed origins from a `CORS_ORIGINS`
env var (defaulting to the Vite dev server) instead of hardcoding
`allow_origins=["*"]` with `allow_credentials=True` — that combination is
actually rejected by browsers per the CORS spec, and isn't needed anyway
since the frontend authenticates with a Bearer token, not cookies.

## Authentication & JWT storage

- Login returns an opaque bearer token (`access_token`) plus `role` and
  `permissions`. The frontend stores both the token and a small user object
  in `localStorage` (see `src/utils/tokenStorage.js`).
- Every outgoing request gets `Authorization: Bearer <token>` attached
  automatically by an axios request interceptor.
- A response interceptor watches for 401s globally: on any 401, it clears
  the stored session and the app treats the user as logged out (shown via
  a toast, then redirected to `/login` the next time a protected route
  renders).
- `ProtectedRoute` additionally checks the role's `permissions` array
  (returned at login) against a `requiredPermission` prop per route group,
  so e.g. a `Researcher` never even sees the Logs/Alerts/Reports nav links,
  and hitting those URLs directly redirects to `/unauthorized`.

## Error handling & notifications

- `src/utils/errorHandler.js` normalizes both FastAPI error shapes —
  `{"detail": "message"}` from `HTTPException`, and
  `{"detail": [{"loc": [...], "msg": "..."}]}` from Pydantic validation
  (422s) — into one readable string.
- Every page shows that message in an inline error banner AND fires a
  `react-toastify` error toast.
- Every mutating action (login, scan, logout) fires a success toast on
  the happy path.
- Every data-fetching page (`Logs`, `Alerts`, `Reports`, `Dashboard`) shows
  a spinner while loading and a clear empty state before any data exists.

## Testing

See `docs/TESTING_CHECKLIST.md` for a full manual pass, and
`postman/ThreatAnalysisAPI.postman_collection.json` for an importable,
auto-authenticating collection covering every endpoint (including expected
401/403/422 failure cases).

## Deploying

See `docs/PRODUCTION_BUILD.md` first, then whichever of
`docs/DEPLOYMENT_GITHUB.md`, `docs/DEPLOYMENT_AWS.md`, or
`docs/DEPLOYMENT_AZURE.md` matches your target.

## Known limitations (intentional, called out rather than hidden)

- `DETECTION_LOGS`, `ALERTS`, and `ACTIVE_TOKENS` in the backend are
  in-memory — they reset on restart and won't be shared across multiple
  worker processes/containers. Fine for the single-process dev/demo setup
  here; swap for Postgres/Redis before scaling out (noted inline in
  `backend/main.py` and in the deployment docs).
- The ML model retrains on a synthetic bootstrap dataset at every backend
  startup. It's deliberately structured so you can swap `train_model()`
  for a `joblib.load()` of a real trained model once you have labeled
  production detections.
