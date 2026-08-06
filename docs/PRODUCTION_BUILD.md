# Production Build Instructions

## Backend

```bash
cd backend
python3 -m venv venv && source venv/bin/activate
pip install -r requirements.txt

# Set real CORS origins (your deployed frontend URL(s))
export CORS_ORIGINS="https://your-frontend-domain.com"

# Run with multiple workers behind a reverse proxy (nginx/ALB/etc.)
pip install gunicorn
gunicorn main:app -k uvicorn.workers.UvicornWorker -w 4 -b 0.0.0.0:8000
```

Notes:
- The ML model currently retrains on a synthetic bootstrap dataset every
  process start. For multi-worker deployments this is fine (each worker
  trains its own identical copy in milliseconds), but once you have real
  labeled detections, persist a trained model with `joblib.dump()` and
  load it in `on_startup()` instead of calling `train_model()`.
- `DETECTION_LOGS` / `ALERTS` / `ACTIVE_TOKENS` are in-memory — they will
  NOT be shared across multiple worker processes or survive a restart.
  For real production use, move these to Postgres/Redis before scaling
  past a single worker.

## Frontend

```bash
cd frontend
npm install

# Point the build at your real backend URL, or leave empty ("") if you're
# reverse-proxying /api/* to the backend from the same origin (recommended
# — see nginx.conf).
echo "VITE_API_BASE_URL=" > .env.production

npm run build
# Output: frontend/dist/  — deploy this as a static site (S3+CloudFront,
# Azure Static Web Apps, nginx, Vercel, Netlify, etc.)
```

To sanity-check the production build locally before deploying:

```bash
npm run preview
```

## Docker (both together)

```bash
docker compose build
docker compose up -d
# Frontend: http://localhost:8080
# Backend:  http://localhost:8000
```
