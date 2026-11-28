# PEP Brands Purchase Order Management

A purchase order workspace for preparing orders and moving them through a clear review process. The current app includes a Next.js landing page, an initial Supabase PostgreSQL schema, and server-side health checks at `/api/health` and assignment-required `/health`. Authentication, PO CRUD/approval, and PDF handling are planned for later milestones.

## Prerequisites

- Node.js 20.9 or newer
- npm

## Install

```bash
npm install
```

No environment variables or external services are required to run the landing page. `.env.example` lists names reserved for later milestones; they are not read by this version of the application.

## Local development

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). To create and run a production build locally:

```bash
npm run build
npm start
```

## Deploy to Vercel

1. Push the project to a Git repository you control.
2. In Vercel, create a project and import that repository.
3. Keep the detected Next.js framework and default build settings (`npm run build`).
4. Deploy. No database, authentication, or environment variables are needed for this milestone.

Vercel can also deploy from the command line with the Vercel CLI: run `vercel` to create/link a project, then `vercel --prod` to deploy. Deployment and publishing are intentionally left to the project owner.

## Current scope

This milestone adds a Supabase PostgreSQL schema and server-side database health check. Authentication, PO CRUD/approval, and PDF extraction are not implemented yet.

## Supabase database (Milestone 2)

The application uses a server-only PostgreSQL connection for its health check. It does not use a Supabase service-role key, and no database credential is exposed to browser code.

### Supabase project setup

1. Create a Supabase project and keep its database password private.
2. In the project Dashboard, open **Connect** and copy the **Transaction pooler** URI. This mode is appropriate for short-lived Vercel serverless functions. Preserve the host, port, username, database, and password from the supplied URI; percent-encode reserved characters in the password.
3. The server connection enforces TLS certificate and hostname verification. Download the database root certificate from **Database Settings → SSL Configuration** in Supabase, then set `DATABASE_SSL_CA` to the PEM certificate contents in `.env.local` and in Vercel server environment variables. Keep the PEM value out of browser code. Remove SSL query parameters (`sslmode`, `sslrootcert`, `sslcert`, and `sslkey`) from the copied URI; the server configures TLS itself using the supplied CA.
4. Create `.env.local` in the project root and set `DATABASE_URL` to that URI. `.env.local` is ignored by Git. Never rename it to a `NEXT_PUBLIC_*` variable or import database code into a Client Component.
5. For Vercel, add the same variable under **Project Settings → Environment Variables** for the environments where the app will run. Do not commit the value.

`.env.example` lists `DATABASE_URL` and `DATABASE_SSL_CA` as blank names only; neither value is committed. The landing page and production build still work without this variable. Until it is configured, both `/api/health` and `/health` return HTTP 503.

### Apply the SQL migration

The versioned migration is in `supabase/migrations/`. The Supabase CLI is a development dependency. From the project root:

```bash
npx supabase login
npx supabase link --project-ref <your-project-ref>
npx supabase db push --remote
npx supabase migration list --remote
```

Use the project reference shown in the Supabase Dashboard. `db push` applies pending repository migrations and records them in Supabase migration history. Do not paste this migration into the remote SQL Editor and then also run `db push`; direct remote schema edits bypass migration history. A local reset with `npx supabase db reset` is available when Docker Desktop is installed and the local Supabase stack is running.

### Test the health endpoint

After setting `DATABASE_URL` in `.env.local`, start the app:

```bash
npm run dev
```

Request either `http://localhost:3000/api/health` or the assignment-compatible `http://localhost:3000/health` (for example, `curl.exe -i http://localhost:3000/health`). Both paths use the same handler. A successful `SELECT 1` returns HTTP 200 with `{ "status": "ok", "database": "reachable" }`. Missing, malformed, or unavailable database configuration returns HTTP 503 with `{ "status": "error", "database": "unavailable" }`. The response does not contain the connection string, provider error, or stack trace. Server logs include a sanitized PostgreSQL/TLS error code, a diagnostic category, and a safe remediation hint where applicable; raw provider messages and credentials are never logged.

### Initial schema and security notes

The migration creates `profiles` linked to `auth.users`, `user_roles` with a composite `(user_id, role)` key so a user can hold both roles, the `po_status` enum, and a minimal `purchase_orders` table. Its generated normalized PO number is uppercase with whitespace removed, and a database unique constraint makes that normalized value globally unique. The source PO number is retained for display. The normalization rule preserves punctuation, so `PO-2026-001` and ` po - 2026-001 ` collide after normalization.

RLS is enabled on the three tables with no client policies yet, so Supabase's client-facing Data API cannot read or write them until a later authorization milestone adds policies. This application milestone connects through a server-only database URL; treat that URL as a privileged secret. Authentication and application authorization are not implemented here.

### Setup checks still required

This workspace does not currently contain Supabase project credentials. After creating/linking your project, apply the migration and verify it appears in `npx supabase migration list --remote`; then set `DATABASE_URL` and confirm the endpoint returns HTTP 200. Until those steps are completed, hosted migration application and successful database connectivity remain unverified.
