# Testing Checklist

Run through this after any integration change, before merging or deploying.

## 1. Backend — standalone

- [ ] `uvicorn main:app --reload` starts with no errors; `/api/health` returns `{"status":"ok","model_loaded":true}`
- [ ] Swagger UI loads at `/docs`
- [ ] `POST /api/auth/login` with each seeded user (`analyst`, `soc`, `admin`, `researcher`) returns 200 + correct `role` + `permissions`
- [ ] `POST /api/auth/login` with a wrong password returns 401 with a `detail` message
- [ ] `POST /api/auth/login` with a missing field (e.g. no `password`) returns 422 with a pydantic validation `detail` array
- [ ] `POST /api/scan` without an `Authorization` header returns 401
- [ ] `POST /api/scan` as `researcher` (has `scan_file`) succeeds; response includes `md5`, `sha256`, `indicators`, `risk_assessment`, `ml_prediction`
- [ ] `POST /api/scan` with an empty file returns 400
- [ ] `POST /api/scan` with a file containing `powershell` / `http://` text raises the risk score and (if confidence ≥ 80% and label is Trojan/Ransomware/Worm) creates an alert
- [ ] `GET /api/logs` as `researcher` (lacks `view_logs`) returns 403
- [ ] `GET /api/logs` as `analyst` returns 200 with the scans performed so far
- [ ] `GET /api/alerts` returns 200 and only contains high-confidence Trojan/Ransomware/Worm entries
- [ ] `GET /api/reports/latest` as `researcher` (lacks `view_reports`) returns 403; as `analyst` returns 200 with a populated `summary_text`
- [ ] `GET /api/dashboard/trends` returns 200 for any role with `view_dashboard`
- [ ] `POST /api/auth/logout` invalidates the token — a subsequent authenticated call with the same token returns 401

## 2. CORS

- [ ] With the frontend running on `http://localhost:5173` and backend on `http://localhost:8000`, a login request from the browser succeeds (check DevTools Network tab — no CORS error in console)
- [ ] Requesting from an origin NOT in `CORS_ORIGINS` is blocked by the browser (sanity check the allowlist is actually restrictive)

## 3. Frontend — auth flow

- [ ] Visiting `/dashboard` while logged out redirects to `/login`
- [ ] Logging in with valid credentials redirects to `/dashboard` (or wherever the user was headed)
- [ ] Logging in with invalid credentials shows an error banner AND a failure toast, and does not navigate away
- [ ] Refreshing the page while logged in keeps the session (token read from localStorage)
- [ ] Clicking "Log out" clears the session, shows a success toast, and returns to `/login`
- [ ] After a 401 from any API call (e.g. manually expire/delete the token), the app logs the user out and shows a "session expired" toast

## 4. Frontend — RBAC / Protected Routes

- [ ] Logging in as `researcher` (permissions: `scan_file`, `view_dashboard`) hides Logs/Alerts/Reports nav links
- [ ] Manually navigating a `researcher` session to `/logs` redirects to `/unauthorized`
- [ ] Logging in as `admin` shows all nav links and all pages load

## 5. Frontend — Scan page

- [ ] Selecting a file (click or drag-drop) shows the filename
- [ ] Clicking "Run Scan" disables the button and shows a spinner while the request is in flight
- [ ] A successful scan renders: risk gauge, MD5/SHA-256, indicator table, ML prediction + probabilities
- [ ] A high-risk result (alert_raised: true) shows the alert banner and a failure-styled toast
- [ ] A backend error (e.g. stop the backend mid-request) shows an error banner with a readable message, not a raw stack trace

## 6. Frontend — Logs / Alerts / Reports / Dashboard

- [ ] Each page shows a spinner while loading
- [ ] Each page shows an error banner + toast if the request fails
- [ ] Each page shows a sensible empty state before any scans have been run
- [ ] "Refresh" / "Regenerate" buttons re-fetch and update the view

## 7. Docker / integration

- [ ] `docker compose up --build` starts both containers; backend passes its healthcheck before frontend starts
- [ ] Visiting `http://localhost:8080` loads the frontend, and login/scan/logs all work through the nginx proxy (no CORS involved, since it's same-origin in this setup)
- [ ] `docker compose down` cleans up both containers

## 8. Postman

- [ ] Import both files from `/postman`, select the "Threat API - Local Dev" environment
- [ ] Run "Login" — confirm `access_token` collection variable gets populated automatically
- [ ] Run every other request in the collection in order — confirm each returns the expected status code
