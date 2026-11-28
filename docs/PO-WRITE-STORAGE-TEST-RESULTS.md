# Milestone 4B runtime verification

## Status

The integration harness is available at `scripts/test-po-write-storage.mjs`.
It uses `@supabase/supabase-js` with the public publishable key and password
sign-in for each assignment account. It does not read `.env.local`, request a
service-role key, print credentials/tokens, or delete test data automatically.

**Runtime test status: NOT RUN.** At preparation time, the process environment
did not contain the Supabase URL, publishable key, or any of the four test
account password variables. Therefore no authenticated API or Storage behavior
is claimed as passed or failed.

## Case matrix

| Area | Runtime case | Result |
| --- | --- | --- |
| Sessions | Sign in as creator1, creator2, approver1, and lead1 | Not run — credentials unavailable |
| PO creation | Creator insert, owner derived from session, default DRAFT | Not run |
| PO creation | Explicit creator_id and status manipulation denied | Not run |
| PO writes | Own DRAFT edit allowed; cross-Creator edit denied | Not run |
| PO writes | Creator cannot modify ownership/status; Approver cannot insert/edit | Not run |
| Line items | Creator add/update/delete on own editable PO | Not run |
| Line items | Cross-Creator insert/update/delete denied; reads follow parent PO visibility | Not run |
| Line items | Approver writes denied | Not run |
| Storage configuration | Private bucket, 5,242,880 bytes, application/pdf | Not run |
| Storage upload | creator1 uploads sample_1_digital.pdf to its deterministic DRAFT path | Not run |
| Storage reads | Owner allowed; other Creator, Approver on DRAFT, and anon denied | Not run |
| Storage writes | Overwriting the original is denied | Not run |

The harness cannot verify the Approver-positive case for a SUBMITTED PO or
Approver line-item reads for a SUBMITTED PO: this milestone has no submit API,
and the harness intentionally does not bypass RLS to change status. That case
requires an authorized submitted test fixture or the later workflow milestone.
The Approver edit and line-item write attempts in this harness target a DRAFT
PO, which is intentionally invisible to an Approver; a visible SUBMITTED-row
write denial remains untested for the same reason.

## Configure and run

In a temporary shell, provide these process environment variables from a
password manager or other secure source. Do not put the passwords in this file,
`.env.local`, source control, command history, or the command line:

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (publishable/anon key only)
- `TEST_CREATOR1_PASSWORD`
- `TEST_CREATOR2_PASSWORD`
- `TEST_APPROVER1_PASSWORD`
- `TEST_LEAD1_PASSWORD`

Emails are fixed in the script to the four assignment accounts. Run:

```bash
node scripts/test-po-write-storage.mjs
```

The harness refuses a service-role-style key, creates only uniquely named
`TEST-4B-<run-id>-...` POs, uses `test-data/sample_1_digital.pdf`, and prints
the exact IDs, PO numbers, owner emails, and (if uploaded) Storage path needed
for manual cleanup. It does not delete rows or objects. A nonzero exit indicates
one or more failed cases or missing configuration.

## Cleanup

1. Keep the harness output. For each printed Storage path, open Supabase
   Dashboard **Storage → `purchase-order-pdfs`** and delete only that exact
   object. Normal user DELETE is intentionally unavailable.
2. Copy the exact `PO_ID`, `PO_NUMBER`, and corresponding `OWNER_EMAIL` values
   into the six rows in `supabase/tests/po_write_storage_cleanup.sql`. Leave
   both ID and PO number empty for unused rows; do not use wildcards.
3. Run the cleanup SQL in the Supabase SQL Editor. It verifies that each ID,
   exact PO number, and owner email agree, refuses cleanup while a matching
   Storage object remains, deletes only those POs, and lets the FK cascade
   remove their line items. It never deletes Auth users or other POs.
4. Confirm the SQL Editor reports the expected deleted TEST-4B rows and that
   the exact Storage paths are absent.

No runtime authorization result is inferred from the migration or policy
definitions. After credentials are configured and the harness is run, update
the case matrix with its actual passed, failed, or untested results.
