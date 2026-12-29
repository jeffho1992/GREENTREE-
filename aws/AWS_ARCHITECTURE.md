# GreenTree AWS Cloud Architecture & Migration Guide

GreenTree is architected to deploy cleanly to **AWS `eu-west-2` (London)** for UK property portfolios using managed, serverless-friendly services with zero EC2 maintenance.

## 1. Architecture Overview

```text
   Web Browser / Mobile App (Capacitor Android/iOS)
                        │
                        ▼
        Application Load Balancer (ALB)
        Health check: GET /api/v1/health
                        │
                        ▼
         Amazon ECS Fargate (Next.js Standalone)
          ├── Amazon EFS (/mnt/efs/greentree/db.json)   [Encrypted persistent DB]
          ├── Amazon S3  (uploads/*)                    [AES-256 compliance PDFs]
          ├── Amazon SES v2                             [Rent/Doc reminders & Move-in Packs]
          └── Amazon CloudWatch Logs                    [30-day container logs]
```

## 2. AWS Services Mapped to GreenTree

| Component | Local Dev | AWS Production | Code Integration |
|---|---|---|---|
| Web & REST API | `npm run dev` | **ECS Fargate + ECR + ALB** | `next.config.ts` (`output: "standalone"`), `Dockerfile` |
| Compliance PDFs & Uploads | `data/uploads/` | **Amazon S3** (AES-256, versioned, private) | `src/lib/storage.ts` (`AWS_S3_BUCKET`) |
| Database (`db.json`) | `data/db.json` | **Amazon EFS** (encrypted in-transit & at-rest) | `GREENTREE_DATA_DIR=/mnt/efs/greentree` |
| Email Reminders & Move-in Pack | Nodemailer SMTP | **Amazon SES v2** (raw MIME w/ PDF attachments) | `src/lib/reminders.ts` (`AWS_SES_ENABLED`, `AWS_SES_FROM`) |
| Health & Monitoring | Local terminal | **ALB Health Check + CloudWatch Logs** | `GET /api/v1/health` |

## 3. One-Command Deployment

```bash
chmod +x aws/deploy.sh
AWS_REGION=eu-west-2 \
SES_FROM="GreenTree <noreply@yourdomain.co.uk>" \
API_KEY="your-strong-random-api-key" \
./aws/deploy.sh
```

After deployment, the script prints `ServiceUrl` (e.g. `http://greentree-alb-xxxx.eu-west-2.elb.amazonaws.com`).
Open `/settings` to verify that **Document Storage = AWS S3** and **Email Transport = AWS SES**.

## 4. Migrating Existing Local Data to AWS

1. **Upload existing compliance documents to S3**:
   ```bash
   aws s3 sync data/uploads/ s3://<DocumentsBucketName>/uploads/ --sse AES256
   ```
2. **Import `db.json`**: Copy your existing `data/db.json` into the EFS access point `/greentree/db.json` (or restore from JSON backup).
3. **Connect Mobile App**: In the GreenTree Mobile App Settings tab, enter your AWS `ServiceUrl` (or custom HTTPS domain) and `API_KEY`.

## 5. Recommended Production Hardening

- **HTTPS / Custom Domain**: Request a free certificate in **AWS Certificate Manager (ACM)**, add an HTTPS `:443` listener to the ALB, and point Route 53 (`app.yourdomain.co.uk`) to the ALB.
- **Automated Daily Reminders**: Add an **Amazon EventBridge Scheduler** rule (daily `08:30 Europe/London`) calling `POST https://<your-domain>/api/v1/reminders` with header `x-api-key: <API_KEY>`.
- **Estimated Monthly Cost (`eu-west-2`)**:
  - ECS Fargate (0.5 vCPU, 1 GB RAM, 1 task): ~£14–£18/month
  - ALB: ~£15/month
  - S3 + EFS + SES + CloudWatch (typical landlord portfolio): <£2/month
  - **Total**: ~£30–£35/month (zero server patching).
