# Take Flight API (local)

Implements the required Make.com → Take Flight API integration.

## Endpoints
- `POST /v1/agents/upsert`

## Required env vars
- `TAKE_FLIGHT_HMAC_SECRET` (required)
- `DATABASE_URL` (required) — Postgres connection string
- `PORT` (optional, default `8787`)

## Run
```bash
cd takeflight-api
npm install
export TAKE_FLIGHT_HMAC_SECRET="..."
export DATABASE_URL="postgres://user:pass@host:5432/db"
npm run dev
```

## Database
On startup, the service runs minimal migrations for:
- `agents`
- `idempotency_keys`

## HMAC headers
- `X-TF-Timestamp`: unix seconds
- `X-TF-Signature`: hex hmac_sha256(secret, `${timestamp}.${rawBody}`)
- `X-Idempotency-Key`: uuid (or any unique string)

The server rejects requests if:
- timestamp is outside 5 minutes
- signature mismatch
- idempotency key reuse with different body hash
