# AWS Deployment Instructions

Two paths are covered: the fastest path (single EC2 instance running
docker-compose) and a more scalable path (ECR + ECS Fargate + S3/CloudFront).
Pick one — don't do both.

---

## Option A — Single EC2 instance (fastest, good for demos/small teams)

1. **Launch an instance**: Ubuntu 22.04, t3.small or larger, security group
   allowing inbound 22 (SSH), 80/8080 (frontend), 8000 (backend, or keep
   internal-only if the frontend proxies to it).

2. **Install Docker**:
   ```bash
   ssh ubuntu@<instance-ip>
   curl -fsSL https://get.docker.com | sh
   sudo usermod -aG docker ubuntu
   sudo apt-get install -y docker-compose-plugin
   ```

3. **Ship the code**:
   ```bash
   # from your machine
   scp -r ./project ubuntu@<instance-ip>:~/threat-app
   ```
   (or `git clone` your repo directly on the instance)

4. **Run it**:
   ```bash
   cd ~/threat-app
   docker compose up -d --build
   ```

5. **Point a domain at it** (optional): create an A record to the instance's
   Elastic IP, then put nginx or an ALB in front for TLS termination
   (Let's Encrypt via `certbot`, or an AWS Certificate Manager cert on an ALB).

---

## Option B — ECR + ECS Fargate + S3/CloudFront (scalable)

### Backend → ECS Fargate

```bash
# 1. Create an ECR repo and push the backend image
aws ecr create-repository --repository-name threat-api-backend
aws ecr get-login-password --region <region> | docker login --username AWS --password-stdin <account-id>.dkr.ecr.<region>.amazonaws.com

cd backend
docker build -t threat-api-backend .
docker tag threat-api-backend:latest <account-id>.dkr.ecr.<region>.amazonaws.com/threat-api-backend:latest
docker push <account-id>.dkr.ecr.<region>.amazonaws.com/threat-api-backend:latest
```

```bash
# 2. Create an ECS cluster (Fargate), task definition, and service
aws ecs create-cluster --cluster-name threat-api-cluster

# Task definition: container port 8000, set CORS_ORIGINS env var to your
# CloudFront/S3 frontend URL. Register via the console or:
aws ecs register-task-definition --cli-input-json file://ecs-task-def.json

aws ecs create-service \
  --cluster threat-api-cluster \
  --service-name threat-api-backend \
  --task-definition threat-api-backend \
  --desired-count 2 \
  --launch-type FARGATE \
  --network-configuration "awsvpcConfiguration={subnets=[<subnet-ids>],securityGroups=[<sg-id>],assignPublicIp=ENABLED}"
```

Put an **Application Load Balancer** in front of the ECS service for a
stable DNS name and TLS (ACM cert).

### Frontend → S3 + CloudFront (static hosting)

```bash
cd frontend
echo "VITE_API_BASE_URL=https://<your-alb-dns-name>" > .env.production
npm install
npm run build

aws s3 mb s3://<your-bucket-name>
aws s3 sync dist/ s3://<your-bucket-name> --delete

# Create a CloudFront distribution pointing at the S3 bucket as origin,
# with a custom error response (403/404 -> /index.html, 200) so React
# Router client-side routes work on refresh.
```

Then set `CORS_ORIGINS` on the backend task to your CloudFront domain
(e.g. `https://d123abc.cloudfront.net`), and redeploy the ECS service.

### Notes

- The in-memory `DETECTION_LOGS`/`ALERTS`/`ACTIVE_TOKENS` in `main.py` won't
  be shared across Fargate tasks. For real multi-task deployments, move
  these to RDS (Postgres) or ElastiCache (Redis) first — see the note in
  `PRODUCTION_BUILD.md`.
- CloudWatch Logs are enabled by default for Fargate tasks — check there
  first if the service won't start.
