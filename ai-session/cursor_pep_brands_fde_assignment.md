# PEP Brands FDE assignment
_Exported on 11/28/2026 at 10:32:02 GMT+5:30 from Cursor (3.32.10)_

---

**User**

I am building the PEP Brands FDE Technical
Assignment.

Read the COMPLETE assignment PDF carefully,
including all 9 pages, tables, diagrams,
workflow descriptions and submission requirements.

Your first task is to understand the project.
Do not write application code yet.

Create the following files:

1. docs/ASSIGNMENT.md
   - Business problem
   - Users and their roles
   - All compulsory features
   - All approval workflow rules
   - All PDF extraction requirements
   - All validation rules
   - Database and storage requirements
   - Deployment requirements
   - Submission requirements

2. docs/ACCEPTANCE-CHECKLIST.md
   - Every feature that must work
   - Expected behavior
   - Expected HTTP status codes
   - Test cases for every important rule

3. docs/SCORING-PRIORITIES.md
   - Marks assigned to each section
   - Compulsory vs optional features
   - Recommended implementation priority

Important:
- Do not omit any requirement.
- Preserve the exact workflow and restrictions.
- Clearly distinguish compulsory features from
  optional OCR.
- Do not invent additional requirements.
- Mention any ambiguous requirements separately.

Before finishing, show me a summary of the
assignment and list all the files created.

Do not modify application code.

---

**Cursor**

I'll read the full assignment PDF first and capture every requirement before writing the three docs. No application code will be changed.

The PDF text is complete across all 9 pages. I’ll recover the truncated example JSON so field names stay exact, then write the three docs from the brief only.

The brief is nine pages, and the example JSON is clipped in the PDF. I’ll record that as an ambiguity and write the three docs from the stated requirements only.

The assignment is a small live internal tool that replaces PEP Brands' inbox-and-spreadsheet purchase-order process for mCaffeine and HYPHEN. No application code was written.

A PO says what was bought, from whom, in what quantity, at what price, and for what total. Once it is approved, the company pays it. Today an operations executive retypes the PDF into a sheet and Finance approves over WhatsApp or email. That produces mistyped amounts, duplicate PO numbers, approvals anyone can type (including the creator), no reliable "who and when," and PDFs stuck in personal inboxes.

## What has to be built

**Compulsory Core A (25).** Email or username login, passwords hashed with bcrypt or argon2 (a hosted auth service is allowed; the authorization rules stay yours). Four users: `creator1` and `creator2` (Creators), `approver1` (Approver), `lead1` (Creator + Approver). The server enforces every rule even from curl or Postman.

Each PO has one status:

`DRAFT` —submit by its creator→ `SUBMITTED` —approve→ `APPROVED` (final)

`SUBMITTED` —reject with a reason→ `REJECTED` —the same creator edits that same PO and submits again→ `SUBMITTED`

Nobody can approve or reject their own PO. Only Approvers can decide (403 otherwise). No login is 401. A creator can list, open, edit, and submit only their own POs, and can edit only in `DRAFT` or `REJECTED`. Opening someone else's PO by ID is 403 or 404. A second approve is 400 or 409. Every submit, approve, reject, and resubmit writes an append-only history entry (who, what, server time, remark) on the PO page.

**Compulsory Core B (20).** Public free-tier URL, hosted database, unique PO number in the database itself, PDFs in object storage and openable from the PO page, `/health` (OK only if the app can reach the database), no stack traces, logs with timestamp and message, secrets only in env vars plus `.env.example`.

**Part 1 (15, attempt in order).** L1 (8) reads a digital PDF text layer, max 5 MB, into an editable review form: PO number, date, vendor, total, checks, extraction method saved and shown. L2 (7) adds an editable line-item table. The PO is created as `DRAFT`. Checks run on the server and block submit: required fields, positive quantity and unit price, currency formats such as `₹1,24,500.00` and `Rs. 124500` parsing to the same value, line maths and PO maths within ₹1, and duplicates rejected by the unique constraint without revealing the other PO. A scan or garbled text layer must not fill the form with garbage.

**Optional OCR (0 screening marks).** `sample_4_garbled.pdf`. Skipping it is fine if the "can't be read automatically" message is shown.

**Also compulsory:** a two-page README (5) and the full AI transcript in `/ai-session/` (5). Interview, if shortlisted, is 30. A finished Core with no PDF reading can still score 85. Deadline is **28 Nov 2026, 10:00 PM IST**. The repo must be public and named `<AdmissionNumber>_mCaffeine_FDE`.

Ambiguities are listed at the end of `docs/ASSIGNMENT.md`. The main ones are 403 vs 404, 400 vs 409, the HTTP code when `lead1` acts on their own PO, who can see POs that are not `SUBMITTED`, and the example JSON line-total key, which is clipped in the PDF after `line_to`.

## Files created

- `docs/ASSIGNMENT.md`
- `docs/ACCEPTANCE-CHECKLIST.md`
- `docs/SCORING-PRIORITIES.md`

---

**User**

The initial assignment documentation is complete.

Now analyse all four sample PDFs inside test-data/.

For each PDF, identify:

1. Whether the text layer is readable.
2. PO number and date.
3. Vendor name.
4. All line items.
5. Printed PO total.
6. Calculated total.
7. Expected application behavior.

Pay special attention to the mismatch in Sample 2,
duplicate PO number in Sample 3, and garbled
text layer in Sample 4.

Create docs/SAMPLE-PDF-ANALYSIS.md.

Do not implement any application code yet.
Do not invent extracted information.

---

**Cursor**

I’ll inspect the four PDFs in `test-data/` and record only what is actually in each file: text layer, fields, totals, and the behavior the assignment expects.

The text layers are out. Sample 1–3 read cleanly and differ from the brief’s example PO; Sample 4’s text is garbage. I’ll check layout and the visual page so Sample 4 isn’t guessed.

---

**User**

completed the task

