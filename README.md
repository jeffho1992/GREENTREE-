# GreenTree Property Management System

UK residential property management platform (Next.js App Router + Shared REST API + PDF Reports + Email Reminders + React/Capacitor Mobile App).

## Features

- **Web Portal (`src/`)**: Properties, Tenants, Tenancies (with edit & auto `upcoming` → `active` status), Rent Roll (with partial payment tracking & filters), UK Compliance Checklist & Document Vault, Bilingual EN / 繁體中文 UI, responsive mobile navigation.
- **Shared REST API (`/api/v1/*`)**: CORS-enabled JSON & PDF endpoints shared by the Web UI and Mobile App, with optional API Key authentication (`Bearer`, `X-API-Key`, or `?apiKey=`).
  - `GET /api/v1/health`
  - `GET /api/v1/dashboard`
  - `GET, POST /api/v1/properties` · `GET, PATCH, DELETE /api/v1/properties/:id`
  - `GET, POST /api/v1/tenants` · `GET, PATCH, DELETE /api/v1/tenants/:id`
  - `GET, POST /api/v1/tenancies` · `GET, PATCH, DELETE /api/v1/tenancies/:id`
  - `GET /api/v1/rent` · `POST /api/v1/rent/:id/pay`
  - `GET, POST /api/v1/documents`
  - `GET, PATCH /api/v1/settings`
  - `GET, POST /api/v1/reminders`
  - `GET /api/v1/reports/tenancy-agreement?tenancyId=...`
  - `GET /api/v1/reports/rent-statement?tenancyId=...&from=...&to=...`
  - `GET /api/v1/reports/portfolio-summary`
- **PDF Reports (`/reports`)**: UK Assured Shorthold Tenancy (AST) agreement template, Rent Statement (with date range & balance ledger), and Portfolio Compliance & Rent Summary.
- **Email Reminders (`/reminders`, `/settings`)**: Configurable SMTP (UI or `SMTP_HOST`/`SMTP_PORT`/`SMTP_USER`/`SMTP_PASS`/`SMTP_FROM` env vars), rent due/overdue and compliance expiry detection, duplicate-send protection, test email, and cron-friendly `POST /api/v1/reminders`.
- **Mobile App (`mobile/`)**: React + Vite + Capacitor Android/PWA app consuming `/api/v1/*`, supporting Overview, Properties, Rent quick mark-paid, PDF downloads, and Reminders.

## Quick Start

### Web & API Server

```bash
npm install
npm run dev
# Runs at http://localhost:3000
```

### Tests, Lint & Build

```bash
npm test
npm run lint
npm run build
```

### Mobile App (PWA & Android)

```bash
cd mobile
npm install
npm run dev          # Mobile PWA dev server (http://localhost:5173, proxies /api -> localhost:3000)
npm run cap:sync     # Build web bundle & sync into Capacitor Android project
cd android && ./gradlew assembleDebug
```
