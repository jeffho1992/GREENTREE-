# GreenTree AWS Cloud Architecture & Migration Guide

GreenTree is architected to deploy cleanly to **AWS `eu-west-2` (London)** for UK property portfolios using managed, serverless-friendly services with zero EC2 maintenance.

## 1. Architecture Overview

```text
   Web Browser / Mobile App (Capacitor Android/iOS)
                        │  HTTPS (ACM TLS 1.3)
                        ▼
        Application Load Balancer (ALB)
        Health check: GET /api/v1/health
                        │
                        ▼
         Amazon ECS Fargate (Next.js Standalone, linux/amd64, 1 task)
          ├── Amazon EFS (/mnt/efs/greentree/db.json)   [Encrypted persistent DB]
          ├── Amazon S3  (uploads/*)                    [AES-256 compliance PDFs]
          ├── AWS Secrets Manager                       [GREENTREE_API_KEY]
          ├── Amazon SES v2                             [Rent/Doc reminders & Move-in Packs]
          └── Amazon CloudWatch Logs                    [30-day container logs]
```

## 2. AWS Services Mapped to GreenTree

| Component | Local Dev | AWS Production | Code Integration |
|---|---|---|---|
| Web & REST API | `npm run dev` | **ECS Fargate + ECR + ALB (HTTPS)** | `next.config.ts` (`output: "standalone"`), `Dockerfile` |
| Compliance PDFs & Uploads | `data/uploads/` | **Amazon S3** (AES-256, versioned, private) | `src/lib/storage.ts` (`AWS_S3_BUCKET`) |
| Database (`db.json`) | `data/db.json` | **Amazon EFS** (encrypted, single-writer) | `GREENTREE_DATA_DIR=/mnt/efs/greentree` |
| API Key Secret | Local env / DB | **AWS Secrets Manager** | Injected via ECS `Secrets` (`GREENTREE_API_KEY`) |
| Email Reminders & Move-in Pack | Nodemailer SMTP | **Amazon SES v2** (raw MIME w/ PDF attachments) | `src/lib/reminders.ts` (`AWS_SES_ENABLED`, `AWS_SES_FROM`) |
| Health & Monitoring | Local terminal | **ALB Health Check + CloudWatch Logs** | `GET /api/v1/health` |

## 3. One-Command Deployment

```bash
chmod +x aws/deploy.sh
AWS_REGION=eu-west-2 \
DOMAIN_NAME="app.yourdomain.co.uk" \
CERT_ARN="arn:aws:acm:eu-west-2:<ACCOUNT_ID>:certificate/<CERT_ID>" \
SES_FROM="GreenTree <noreply@yourdomain.co.uk>" \
API_KEY="your-strong-random-api-key" \
./aws/deploy.sh
```

> **Security note**: Always pass `DOMAIN_NAME` and `CERT_ARN` (an ACM certificate for your custom domain) so traffic is encrypted over HTTPS (`:443`) with automatic HTTP → HTTPS redirect before entering `API_KEY` in the mobile app. Omitting `API_KEY`, `SES_FROM`, `CERT_ARN`, or `DOMAIN_NAME` on subsequent redeploys preserves existing values; pass an explicit empty string (e.g. `SES_FROM=""`) to clear a parameter and revert to SMTP.

After deployment, point your custom domain (Route 53 alias) to the ALB DNS name and open `/settings` to verify **Document Storage = AWS S3** and **Email Transport = AWS SES**.

## 4. Migrating Existing Local Data to AWS

1. **Upload existing compliance documents to S3**:
   ```bash
   aws s3 sync data/uploads/ s3://<DocumentsBucketName>/uploads/ --sse AES256
   ```
2. **Import `db.json`**: Copy your existing `data/db.json` into the EFS access point `/greentree/db.json` (or restore from JSON backup).
3. **Connect Mobile App**: In the GreenTree Mobile App Settings tab, enter your **HTTPS** domain (`https://app.yourdomain.co.uk`) and `API_KEY`.

## 5. Recommended Production Hardening

- **Web Admin Access Control**: Restrict ALB ingress or add ALB Cognito/OIDC authentication before exposing the Web UI publicly.
- **Automated Daily Reminders**: Add an **Amazon EventBridge Scheduler** rule (daily `08:30 Europe/London`) calling `POST https://<your-domain>/api/v1/reminders` with header `x-api-key: <API_KEY>`.
- **Estimated Monthly Cost (`eu-west-2`)**:
  - ECS Fargate (0.5 vCPU, 1 GB RAM, 1 task): ~£14–£18/month
  - ALB: ~£15/month
  - S3 + EFS + Secrets Manager + SES + CloudWatch: <£2.50/month
  - **Total**: ~£32–£36/month (zero server patching).
