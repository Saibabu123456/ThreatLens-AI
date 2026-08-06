# GitHub Deployment Instructions

## 1. Push the repo

```bash
git init
git add .
git commit -m "Initial commit: threat analysis backend + frontend"
git branch -M main
git remote add origin https://github.com/<your-org>/<your-repo>.git
git push -u origin main
```

Make sure `.env`, `node_modules/`, and `dist/` are excluded (already covered
by `frontend/.gitignore` — add a root `.gitignore` too if you keep backend
virtualenvs alongside the repo: `venv/`, `__pycache__/`, `*.pyc`).

## 2. Secrets

In **Settings → Secrets and variables → Actions**, add whatever your chosen
deploy target needs, e.g.:
- `AWS_ACCESS_KEY_ID` / `AWS_SECRET_ACCESS_KEY` (if deploying to AWS)
- `AZURE_CREDENTIALS` (if deploying to Azure)
- `VITE_API_BASE_URL` (if you want CI to bake a specific backend URL into the frontend build)

## 3. Basic CI workflow (build + sanity check on every push)

Create `.github/workflows/ci.yml`:

```yaml
name: CI

on:
  push:
    branches: [main]
  pull_request:
    branches: [main]

jobs:
  backend:
    runs-on: ubuntu-latest
    defaults:
      run:
        working-directory: backend
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-python@v5
        with:
          python-version: "3.11"
      - run: pip install -r requirements.txt
      - run: python -m py_compile main.py
      - run: python -c "import main"  # confirms the app + model train cleanly on import

  frontend:
    runs-on: ubuntu-latest
    defaults:
      run:
        working-directory: frontend
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: "20"
      - run: npm install
      - run: npm run build
```

## 4. Continuous deployment (optional)

Once the CI job above is green, extend it with a deploy step appropriate to
your target:
- **AWS**: add an `aws-actions/configure-aws-credentials` step, then
  `docker build` + `docker push` to ECR, followed by an ECS service update
  (see `DEPLOYMENT_AWS.md`).
- **Azure**: add an `azure/login` step, then push to ACR and update the
  Container App (see `DEPLOYMENT_AZURE.md`).

Keep CI (build/verify) and CD (deploy) as separate jobs/workflows so a
failed deploy credential never blocks you from seeing whether the code
itself is broken.
