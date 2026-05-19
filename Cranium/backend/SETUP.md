# Cranium Backend — Setup Guide

## Prerequisites
- Node.js 18+
- A PostgreSQL database (Railway recommended)
- Google Cloud Console project
- Razorpay account (test mode)
- Cloudflare account (R2 bucket)

---

## 1. Copy environment file

```bash
cp .env.example .env
```

Then fill in each value (see sections below).

---

## 2. Google OAuth

1. Go to [Google Cloud Console](https://console.cloud.google.com/)
2. Create a new project (or select existing)
3. Enable **Google+ API** and **Google OAuth2 API**
4. Go to **Credentials → Create Credentials → OAuth 2.0 Client ID**
5. Application type: **Web application**
6. Authorized redirect URIs:
   - `http://localhost:3000/auth/google/callback` (development)
   - `https://your-app.railway.app/auth/google/callback` (production)
7. Copy **Client ID** and **Client Secret** into `.env`

---

## 3. Railway (PostgreSQL + hosting)

1. Go to [Railway](https://railway.app/) and create a new project
2. Add a **PostgreSQL** plugin — copy the `DATABASE_URL` into `.env`
3. Deploy this `backend/` folder as a new Railway service
4. Set all environment variables in Railway dashboard

---

## 4. Razorpay

1. Sign up at [Razorpay](https://razorpay.com/) and activate test mode
2. Go to **Settings → API Keys → Generate Test Key**
3. Copy `Key ID` → `RAZORPAY_KEY_ID` and `Key Secret` → `RAZORPAY_KEY_SECRET`
4. Go to **Settings → Webhooks → Add New Webhook**
   - URL: `https://your-app.railway.app/api/payments/webhook`
   - Events: `payment.captured`, `subscription.cancelled`
   - Copy the webhook secret → `RAZORPAY_WEBHOOK_SECRET`

---

## 5. Cloudflare R2

1. Go to [Cloudflare Dashboard](https://dash.cloudflare.com/) → **R2**
2. Create a bucket named `cranium-pdfs`
3. Go to **Manage R2 API tokens → Create API token**
   - Permissions: **Object Read & Write**
   - Bucket: `cranium-pdfs`
4. Copy the values into `.env`:
   - `R2_ACCOUNT_ID` — your Cloudflare account ID (top-right of dashboard)
   - `R2_ACCESS_KEY_ID` and `R2_SECRET_ACCESS_KEY` — from the API token

---

## 6. Run database migrations

```bash
npm run db:migrate
```

This creates all tables in your PostgreSQL database.

---

## 7. Start the server

```bash
# Development (auto-restarts on file changes)
npm run dev

# Production
npm start
```

Server runs on `http://localhost:3000`. Visit `/health` to confirm it's up.

---

## 8. Upload built-in book PDFs to R2

Upload your 8 book PDFs to R2 with these keys:
- `books/1.pdf` — The Structure of Scientific Revolutions
- `books/2.pdf` — Thinking, Fast and Slow
- `books/3.pdf` — Meditations
- `books/4.pdf` — The Wealth of Nations
- `books/5.pdf` — A Brief History of Time
- `books/6.pdf` — Crime and Punishment
- `books/7.pdf` — Sapiens
- `books/8.pdf` — Gödel, Escher, Bach

You can upload via the Cloudflare R2 dashboard or using the AWS CLI:
```bash
aws s3 cp your-file.pdf s3://cranium-pdfs/books/1.pdf \
  --endpoint-url https://<R2_ACCOUNT_ID>.r2.cloudflarestorage.com
```

---

## JWT Secrets

Generate strong random secrets:
```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```
Run twice — one for `JWT_ACCESS_SECRET`, one for `JWT_REFRESH_SECRET`.
