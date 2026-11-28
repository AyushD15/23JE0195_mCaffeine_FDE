# 23JE0195 AYUSH DIXIT
# PEP Brands Purchase Order Management

A purchase order workspace for preparing orders and moving them through a clear review process. The current app includes Supabase SSR authentication, role-aware PO visibility, draft PO creation/editing, submission and review workflow endpoints, PostgreSQL audit history, and server-side health checks at `/api/health` and `/health`.

## Prerequisites

- Node.js 20.9 or newer
- npm

## Install

```bash
npm install
```

Supabase Auth configuration is required to use login and the protected dashboard. The public landing page and production build do not require an Auth account.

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
4. Set the environment variables described below in Vercel before deploying. The database connection and Supabase Auth variables are server-configured; the Supabase URL and publishable key are designed for client visibility, and RLS remains the data access boundary.

Vercel can also deploy from the command line with the Vercel CLI: run `vercel` to create/link a project, then `vercel --prod` to deploy. Deployment and publishing are intentionally left to the project owner.

## Current scope

The app uses cookie-based Supabase Auth, login/logout, role authorization, PO draft entry/editing, and submit/review workflow. PDF upload and extraction remain a later milestone.

## Supabase Auth (Milestone 3A)

The app uses `@supabase/ssr` with the Next.js 16 `proxy.ts` convention. The proxy refreshes cookie sessions; protected pages verify identity on the server with `supabase.auth.getClaims()` and do not rely on the proxy alone. Cookies are `HttpOnly`, `SameSite=Lax`, and `Secure` in production. Sign-in uses email and password through a server action. Sign-out clears the Supabase Auth session. There is no public signup page or signup API.

### Configure Auth

1. In the Supabase Dashboard, open **Project Settings → API** and copy the project URL and publishable key (or legacy anon key).
2. Add these names and values to `.env.local` for local development. `.env.example` contains names only:

   ```text
   NEXT_PUBLIC_SUPABASE_URL=
   NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=
   ```

3. Add the same values to the Vercel project environment for the environments you deploy, then redeploy.
4. Keep the service-role key out of this application configuration. It must never be named `NEXT_PUBLIC_*` or included in browser code.

### Login and protected dashboard

Open `/login`, enter an assigned account's email and password, and submit. Successful authentication redirects to `/dashboard`; invalid credentials show a generic error. The dashboard verifies the signed-in identity server-side, displays the authenticated email, and provides a sign-out button. Opening `/dashboard` without a valid session redirects to `/login`.

To check route behavior after setting the Auth variables:

```bash
npm run dev
```

Open `http://localhost:3000/login`. In a signed-out browser, request `http://localhost:3000/dashboard` and confirm it redirects to `/login`. The four Auth accounts and role assignments are provisioned manually in Supabase. Never commit their passwords.

The four assignment accounts are provisioned manually in Supabase Auth and their role rows are stored in `user_roles`. The dashboard verifies role membership server-side and its PO query remains subject to RLS.

## PO data model and financial validation (Milestone 4A)

The new `20261128020000_po_data_model.sql` migration adds nullable `po_date`, `vendor_name`, `document_total`, `extraction_method`, and `pdf_storage_path` columns. These remain nullable so existing rows are not assigned invented values. The existing globally unique generated `normalized_po_number` is unchanged. `purchase_order_items` stores ordered child rows with SKU, description, quantity (`NUMERIC(12,3)`), unit price and line total (`NUMERIC(14,2)`), and timestamps. The printed document total remains separate from the calculated sum of line totals. The PDF reference is a storage key, not a public URL.

The migration enables and forces RLS on the new child table and revokes Data API table privileges; it adds no write policy or client grant. Apply it with the repository's normal migration process only after review. No remote migration has been run as part of this milestone.

The server-only `lib/po/money.ts` and `lib/po/validation.ts` helpers accept decimal strings and use `bigint` paise / thousandths for financial calculations. Money accepts the assignment's rupee, `Rs.`, `INR`, and grouped formats and rejects more than two fractional digits. Quantity supports up to three decimal places to match the selected database precision. Products that fall between paise are rounded half up to the nearest paise. Indian grouping is used for formatted output. Each quantity × price comparison is separate from the PO comparison, which sums the supplied line totals against the printed document total.

Validation keeps the printed total independent from the computed sum. Each individual line total must equal quantity × unit price rounded half up to paise in TypeScript and PostgreSQL. Drafts may have incomplete headers, no items, or a printed document total that differs from the line sum so they can be corrected. Submission requires all header fields and at least one line. The assignment's “within ₹1” rule is implemented as an inclusive ₹1.00 (100 paise) tolerance for the printed document total compared with the sum of line totals. A difference exactly ₹1.00 passes; ₹1.01 does not. The server helper provides UI/API feedback and PostgreSQL rechecks current database values before changing the status.

### Future write-migration security requirements

The `20261128030000_po_write_storage_rls.sql` migration applies those role-aware rules, column grants, and private Storage policies. The create/edit APIs use SECURITY INVOKER RPCs to commit headers and ordered line items atomically; callers retain their normal table grants and RLS checks.

Run the exact-arithmetic regression suite with:

```bash
npm run test:financial
```

This test command uses Node's experimental TypeScript type stripping and therefore needs Node.js 22.6 or newer. The application build remains on the project's Next.js Node.js prerequisite.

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

The initial migration enables RLS on all three tables. The new `20261128010000_authorization_rls.sql` migration adds own-profile/own-role reads, creator-owned PO reads, and submitted-PO reads for approvers; it grants only authenticated SELECT and adds no normal-user writes. Apply the new migration before using the PO read APIs. The health check still uses a server-only PostgreSQL URL; application PO reads use the user-scoped Supabase SSR client so these policies are evaluated for the signed-in user.

### Authorization (Milestone 3C)

`lib/auth/require-user.ts` verifies each API request with Supabase SSR `getClaims()`. `lib/auth/require-role.ts` reads role rows through that user's Supabase client. `GET /api/pos` and `GET /api/pos/[id]` use this client and rely on RLS for row visibility; they do not use the direct PostgreSQL pool or a service-role key. Responses are 401 when unauthenticated, 403 when the signed-in user has no required application role, and 404 for malformed, nonexistent, or inaccessible PO IDs. Internal failures return a generic 500 and write only sanitized diagnostics to server logs. The `private.has_current_user_role` helper checks only the current `auth.uid()` and the `private` schema must remain outside the Data API's exposed schemas.

Milestone 4C adds atomic draft write RPCs. See [docs/AUTHORIZATION-TEST-PLAN.md](docs/AUTHORIZATION-TEST-PLAN.md) for the four-account authorization matrix and fixture/cleanup instructions.

### Setup checks still required

The Milestone 5 workflow migration `20261128050000_po_submission_approval_workflow.sql` is new and has not been applied remotely. Review it, then apply using the Supabase CLI as described in the database section. This implementation does not deploy or change remote database state.

### Draft PO creation and editing (Milestone 4C)

Creators can create a DRAFT PO at `/pos/new` and edit their own DRAFT or REJECTED POs from the dashboard. The server verifies the Supabase Auth claims and CREATOR role for every write. Header and ordered line-item writes use the authenticated Supabase client and SECURITY INVOKER RPCs. The database defaults ownership, status, IDs, and timestamps; request bodies cannot set those fields. The globally unique normalized PO number remains enforced by PostgreSQL.

Money is submitted as decimal strings and converted to exact decimal text before PostgreSQL `NUMERIC(14,2)` storage. Quantity uses the existing `NUMERIC(12,3)` precision. The printed document total remains separate from line values. Line arithmetic must match exactly after half-up paise rounding; a line mismatch is rejected with a field error. A document-total mismatch remains saveable in a DRAFT; the submit workflow applies its configured inclusive ₹1.00 tolerance. An empty item list displays “Line items not checked” and cannot be submitted.

For local API integration testing, start the app and provide process environment variables `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `PO_TEST_APP_URL`, and `TEST_CREATOR1_PASSWORD`, `TEST_CREATOR2_PASSWORD`, `TEST_APPROVER1_PASSWORD`, `TEST_LEAD1_PASSWORD`. Run `node scripts/test-po-create-edit-api.mjs`. The script uses real cookie-based sessions, creates unique `TEST-4C` records, never reads `.env.local`, and does not delete test data. Review its printed exact PO IDs and remove only those test rows after verifying ID, owner, and number. For the lead1 versus creator1 SUBMITTED-RPC test, provide `PO_TEST_CREATOR1_SUBMITTED_ID` for a disposable row created by creator1. To cover REJECTED/SUBMITTED/APPROVED edit cases, optionally provide disposable Creator-owned `PO_TEST_REJECTED_ID`, `PO_TEST_SUBMITTED_ID`, and `PO_TEST_APPROVED_ID`; the rejected case is modified to confirm editability, so never point it at ordinary assignment data.

## Submission and approval workflow (Milestone 5)

Creators may submit their own complete DRAFT or REJECTED PO. The database validates the locked current header and line rows in the status transition transaction, requires at least one line, preserves exact individual line arithmetic, and compares the printed document total with the sum of printed line totals using an inclusive ₹1.00 tolerance. Exactly ₹1.00 passes; ₹1.01 does not. The line-item write trigger locks the parent PO, serializing direct Data API writes against submission. Drafts can still be saved with incomplete headers, zero lines, or a document-total mismatch.

Approvers can approve or reject SUBMITTED POs. Rejection requires a nonblank reason. `lead1` can act in both roles but cannot review a PO they created. Row locks ensure only one concurrent transition wins. Status history is append-only for normal users and visible only when its PO is visible under existing RLS. The review RPC returns its decision and audit row directly because an Approver loses SELECT visibility after the transition.

The new migration is `supabase/migrations/20261128050000_po_submission_approval_workflow.sql`. It is not applied remotely by this change. Review it, then apply through the Supabase CLI migration workflow. It removes the 4C complete-header constraint to allow correctable drafts; it preserves the exact line-item arithmetic constraint and existing RLS policies and grants.

Run local logic checks with `npm run test:financial`, `npm run test:po-validation`, and `npm run test:po-submission`. For runtime checks, provide process environment variables `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `PO_TEST_APP_URL`, and the four `TEST_*_PASSWORD` variables, start the app, then run `npm run test:workflow`. The script uses actual cookie sessions, never reads `.env.local`, and does not delete test POs. It prints their IDs and exact test numbers for manual cleanup. PDF upload and extraction remain a separate milestone.
