# Azure Deployment Instructions

Path covered: Azure Container Registry (ACR) + Azure Container Apps for the
backend, and Azure Static Web Apps for the frontend. This mirrors the
AWS ECR/Fargate + S3/CloudFront shape and needs no VM management.

## 1. Resource group + registry

```bash
az login
az group create --name threat-api-rg --location eastus

az acr create --resource-group threat-api-rg \
  --name threatapiregistry --sku Basic
az acr login --name threatapiregistry
```

## 2. Backend → Azure Container Apps

```bash
cd backend
docker build -t threatapiregistry.azurecr.io/threat-api-backend:latest .
docker push threatapiregistry.azurecr.io/threat-api-backend:latest

az containerapp env create \
  --name threat-api-env \
  --resource-group threat-api-rg \
  --location eastus

az containerapp create \
  --name threat-api-backend \
  --resource-group threat-api-rg \
  --environment threat-api-env \
  --image threatapiregistry.azurecr.io/threat-api-backend:latest \
  --registry-server threatapiregistry.azurecr.io \
  --target-port 8000 \
  --ingress external \
  --env-vars CORS_ORIGINS="https://<your-static-web-app-hostname>" \
  --min-replicas 1 --max-replicas 3
```

Note the FQDN Azure gives the container app (e.g.
`https://threat-api-backend.<region>.azurecontainerapps.io`) — that's your
backend URL for the frontend build below.

## 3. Frontend → Azure Static Web Apps

```bash
cd frontend
echo "VITE_API_BASE_URL=https://threat-api-backend.<region>.azurecontainerapps.io" > .env.production
npm install
npm run build
```

Deploy `dist/` with the Static Web Apps CLI:

```bash
npm install -g @azure/static-web-apps-cli
swa deploy ./dist --deployment-token <token-from-portal>
```

(Get the deployment token from the Static Web App resource in the Azure
Portal, or wire this up via the GitHub Actions integration Azure offers
when you create the Static Web App resource — it will auto-generate a
workflow file that builds and deploys on every push.)

Configure a fallback route for client-side routing by adding
`frontend/staticwebapp.config.json`:

```json
{
  "navigationFallback": {
    "rewrite": "/index.html"
  }
}
```

## 4. Wire CORS both ways

After the Static Web App is live, update the container app's
`CORS_ORIGINS` env var to the real Static Web App hostname:

```bash
az containerapp update \
  --name threat-api-backend \
  --resource-group threat-api-rg \
  --set-env-vars CORS_ORIGINS="https://<your-static-web-app-hostname>"
```

## Notes

- Same in-memory storage caveat as the AWS doc: `DETECTION_LOGS`/`ALERTS`/
  `ACTIVE_TOKENS` don't survive restarts or scale-out past 1 replica as-is.
  For production, back these with Azure Database for PostgreSQL or Azure
  Cache for Redis.
- Container Apps logs are visible via `az containerapp logs show` or in
  the Portal's Log Analytics workspace — check there first if a deploy
  doesn't come up healthy.
