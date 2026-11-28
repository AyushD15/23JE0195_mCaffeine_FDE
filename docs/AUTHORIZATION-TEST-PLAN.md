# Authorization Test Plan

This plan covers the read-only authorization milestone. The fixture SQL creates ten minimal POs using the existing `purchase_orders` schema; it does not add line items or change roles. The fixture IDs are deterministic so the test rows can be recognized and safely removed.

## Fixture data

| ID suffix | Owner | PO number | Status |
|---|---|---|---|
| `a101` | creator1 | `TEST-AUTHZ-C1-DRAFT-20261128` | DRAFT |
| `a102` | creator1 | `TEST-AUTHZ-C1-SUBMITTED-20261128` | SUBMITTED |
| `a103` | creator1 | `TEST-AUTHZ-C1-REJECTED-20261128` | REJECTED |
| `a104` | creator1 | `TEST-AUTHZ-C1-APPROVED-20261128` | APPROVED |
| `a201` | creator2 | `TEST-AUTHZ-C2-DRAFT-20261128` | DRAFT |
| `a202` | creator2 | `TEST-AUTHZ-C2-SUBMITTED-20261128` | SUBMITTED |
| `a203` | creator2 | `TEST-AUTHZ-C2-REJECTED-20261128` | REJECTED |
| `a204` | creator2 | `TEST-AUTHZ-C2-APPROVED-20261128` | APPROVED |
| `a301` | lead1 | `TEST-AUTHZ-L1-DRAFT-20261128` | DRAFT |
| `a401` | approver1 | `TEST-AUTHZ-A1-DRAFT-20261128` | DRAFT |

The full UUIDs are in `supabase/tests/authorization_fixtures.sql`. Run that fixture only in the intended test project after the RLS migration has been applied. It checks all Auth users and profile rows exist and refuses collisions. Use `authorization_fixtures_cleanup.sql` after testing; cleanup matches each exact fixture ID, owner, and PO number.

## HTTP and RLS matrix

| Account/session | Request | Expected result |
|---|---|---|
| No session | `GET /api/pos` | 401; no PO data |
| No session | `GET /api/pos/<valid UUID>` | 401; no PO data |
| No session | `GET /api/pos/not-a-uuid` | 401 because authentication is checked before ID validation |
| creator1 (CREATOR) | `GET /api/pos` | 200; only creator1's four fixture POs |
| creator1 (CREATOR) | Detail for creator1 `a101` | 200 |
| creator1 (CREATOR) | Detail for creator2 `a202` | 404, same as a nonexistent PO |
| creator2 (CREATOR) | `GET /api/pos` | 200; only creator2's four fixture POs |
| creator2 (CREATOR) | Detail for creator1 `a102` | 404, same as a nonexistent PO |
| approver1 (APPROVER) | `GET /api/pos` | 200; exactly the submitted fixtures `a102` and `a202` across both creators |
| approver1 (APPROVER) | Detail for submitted `a102` or `a202` | 200 |
| approver1 (APPROVER) | Detail for any fixture in DRAFT, REJECTED, or APPROVED, including own DRAFT `a401` | 404 |
| lead1 (CREATOR + APPROVER) | `GET /api/pos` | 200; lead1's own `a301` plus all submitted fixture POs (`a102`, `a202`) |
| lead1 (CREATOR + APPROVER) | Detail for own `a301` and submitted `a102`/`a202` | 200 |
| lead1 (CREATOR + APPROVER) | Detail for creator1/creator2 non-submitted fixtures | 404 |
| Any signed-in account | Malformed PO ID | 404 |
| Signed-in account with no role | Either PO API | 403 |
| Any user-scoped request on database failure | Either PO API | Generic 500; response contains no provider message or stack trace |

## Role and direct-write checks

Run these checks through the Supabase Data API using a real signed-in user's JWT, not the SQL Editor's privileged database session. The role helper lives in the non-exposed `private` schema and accepts only a role enum while always checking `auth.uid()`; there must be no client-callable function that accepts an arbitrary user ID.

| Account | Check | Expected result |
|---|---|---|
| creator1 | Select `user_roles` | Only creator1's `CREATOR` row |
| creator2 | Select `user_roles` | Only creator2's `CREATOR` row |
| approver1 | Select `user_roles` | Only approver1's `APPROVER` row |
| lead1 | Select `user_roles` | Both `CREATOR` and `APPROVER` rows |
| Each account | Insert, update, or delete its own `user_roles` row | Denied; role escalation or removal is impossible through a normal-user session |
| Each account | Insert, update, or delete `profiles` rows | Denied |
| Each account | Insert, update, or delete `purchase_orders` rows | Denied in this read-only milestone |
| No session / anon | Select any protected table through the Data API | Denied; no PO data returned |

The migration revokes table privileges from `PUBLIC`, `anon`, and `authenticated`, then grants only `SELECT` to `authenticated`. Policies further filter each SELECT. Confirm these checks with authenticated JWTs because a SQL Editor/admin connection can bypass RLS and does not represent a normal user.

## Suggested execution

1. Apply the new authorization migration to the test Supabase project using the normal migration workflow. Do not use the SQL Editor to apply the migration out of band.
2. Run `authorization_fixtures.sql` in the test project SQL Editor and record the returned IDs.
3. Start the app with its Supabase URL and publishable key configured. Use a private browser session for each of the four provisioned accounts; do not paste passwords or tokens into this document or commit them.
4. While signed into each account, request the listed same-origin `/api/pos` routes. Check both the HTTP status and returned fixture IDs. Make direct PostgREST write attempts with a short-lived JWT held in a private test-client environment to verify table grants and policies; never put the JWT in shell history, source, or screenshots.
5. Run the no-session tests in a separate signed-out browser or request client.
6. Run `authorization_fixtures_cleanup.sql` in the test project and verify that only the nine deterministic fixture IDs were removed.

## Execution status

- **Executed during implementation:** source/migration inspection and read-only live catalog inspection; with the configured project URL/key and no session, `/login` rendered (200), `/dashboard` redirected (307), both PO list/detail APIs returned 401 (including malformed detail ID), and `/api/health` plus `/health` returned 200.
- **Not executed:** authenticated cross-user/RLS tests, real login/logout session flow, fixture insertion/cleanup, direct authenticated Data API write attempts, and migration application.
- **Requires manual verification:** apply the new migration; create fixtures; sign into each real account; run all rows in the matrix with actual sessions; verify direct Data API read/write permissions; clean up fixtures.

Do not report cross-user isolation or role-based RLS as passed until those tests run with real authenticated sessions against the migrated project.
