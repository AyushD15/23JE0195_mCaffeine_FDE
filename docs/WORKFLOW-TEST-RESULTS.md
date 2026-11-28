# Milestone 5 Workflow Test Results

Run date: 2026-11-28

## Local automated checks

| Check | Result | Evidence |
| --- | --- | --- |
| `npm run test:financial` | Passed | 9 tests, including sample 1 correct total, sample 2 ₹18,000 mismatch, exact decimal arithmetic, and empty-line status. |
| `npm run test:po-validation` | Passed | 6 tests, including incomplete draft headers, mismatch drafts, and exact line arithmetic. |
| `npm run test:po-submission` | Passed | 5 tests, including inclusive ₹1.00 boundary, ₹1.01 rejection, required lines/headers, and exact line arithmetic. |
| `npx tsc --noEmit --pretty false` | Passed | Exit code 0. |
| `npm run build` | Passed | Production build completed and listed `/api/pos/[id]/submit` and `/api/pos/[id]/review`. It had to be run outside the restricted sandbox after sandboxed compiler workers returned `spawn EPERM`. |
| `git diff --check` | Passed | Exit code 0; Git printed only line-ending normalization notices. |

## Authenticated workflow integration tests

Not run. `npm run test:workflow` checked process environment variable names only and reported that the Supabase URL, publishable key, app URL, and all four temporary test-password variables were unavailable. No credentials were read from `.env.local`, and no account login or remote workflow assertion is claimed.

The integration harness covers real-cookie sessions for creator1, creator2, approver1, and lead1; submit/review role rules; own-PO/self-review denial; rejection reason; rejected resubmission; immutable submitted edits; audit response; direct status/audit write denial; and concurrent review outcomes. It creates unique `TEST-5-*` PO rows and never automatically deletes them. After a run, verify each printed ID, owner email, and PO number before manually deleting test rows and their history rows. Do not remove ordinary assignment data.

The harness also attempts to move a line item between two DRAFT POs belonging to the same Creator, expects SQLSTATE `42501`, and checks the item's original PO reference remains unchanged. This runtime assertion is not executed until the integration environment is configured.

## Database migration validation

The migration `20261128050000_po_submission_approval_workflow.sql` was inspected in source. It was not executed remotely. PostgreSQL client tooling was not available, and Supabase CLI validation could not run because its telemetry initialization attempted to write outside the workspace and was denied. Therefore SQL parse/execution and actual RLS/locking behavior remain unverified against PostgreSQL. Apply only after review and verify the exact migration history and policies/functions in the intended Supabase project.

The test document records source-level and local results only; database-backed concurrency, RLS enforcement, audit immutability, and account permissions still require running the integration script against a configured test project after the migration is applied.

## Forced RLS audit-owner check

Source inspection confirms the history table has both `ENABLE ROW LEVEL SECURITY` and `FORCE ROW LEVEL SECURITY`; authenticated users receive SELECT only, with no INSERT, UPDATE, or DELETE grant. The transition trigger function is `SECURITY DEFINER`. A read-only catalog query against the configured Supabase connection reported the current role as `postgres` with `BYPASSRLS=true`; existing trigger/helper functions are owned by `postgres` and that role also has `BYPASSRLS=true`. Since the Milestone 5 migration remains unapplied, its function owner is not yet present in the remote catalog. The migration now checks that its creating/current function-owner role has superuser or BYPASSRLS capability and aborts otherwise. Under the observed `postgres` migration connection, the trigger owner can insert its audit row despite FORCE RLS; authenticated direct audit writes remain denied.
