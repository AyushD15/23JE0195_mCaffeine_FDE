# Scoring and implementation priority

Source: PEP Brands FDE Technical Assignment, section 2 and the mark split on page 5, plus sections 3–7. Marks sum to 100. A complete Core with no PDF reading can still score 85 out of 100.

Deadline: 28-11-2026, 10:00 PM IST. Commits after the deadline are not counted. Expected effort is about 30 focused hours. The brief says to deploy early and leave time for testing and the README.

---

## Marks by section

| Part | What it covers | Status in the brief | Marks |
| --- | --- | --- | --- |
| Core A | Login, roles, approval workflow, action history (section 3) | Compulsory | 25 |
| Core B | Public deployment, hosted database, file storage, health check, errors, secrets (section 4) | Compulsory | 20 |
| Part 1 | PDF reading in two levels (section 5) | Attempt; each level scores on its own | 15 |
| README | Section 6 | Compulsory | 5 |
| AI transcript | How the problem was broken down, how the AI was checked, and how its mistakes were fixed | Compulsory | 5 |
| Interview | Document processing and OCR concepts (10), access control (10), explaining the code and a small live change (10) | Shortlisted candidates | 30 |
| **Total** | | | **100** |

Core A + Core B + README + AI transcript + interview = 85. That is the "no PDF reading" ceiling stated in the brief. Part 1's 15 marks sit on top of that ceiling. The interview's 30 marks are only for shortlisted candidates.

### Core A — 25

| Item | Marks |
| --- | --- |
| Login and password hashing | 4 |
| Server-side role and own-data checks | 9 |
| Status flow and approve/reject rules | 8 |
| Action history | 4 |

### Core B — 20

| Item | Marks |
| --- | --- |
| Public URL + hosted database | 6 |
| PDFs in object storage | 4 |
| Health check, friendly errors, logs | 4 |
| Secrets in env vars + `.env.example` | 2 |
| Request journey in README | 4 |

The request journey is scored inside Core B (4) and the README as a whole is a further 5 marks. Both need the same diagram and the browser → backend → storage → database → response write-up.

### Part 1 — 15

| Item | Marks |
| --- | --- |
| L1: digital PDF → header, total, checks, review form | 8 |
| L2: line items from digital PDFs | 7 |

Build the levels in order. Stop wherever time runs out and say so in the README.

### Interview — 30, shortlisted candidates only

| Item | Marks |
| --- | --- |
| Document processing and OCR concepts | 10 |
| Access control | 10 |
| Explaining the code and a small live change | 10 |

The Monday incident in section 4 is interview preparation: the Approve button is failing and 12 POs need clearing by noon, explained using the health check, logs, and config. It is not a separate build mark.

---

## Compulsory, scored attempt, and optional

### Compulsory

These are labelled compulsory in the brief.

- Core A, all of it: login, the four users, server-side authorization, the status flow, the seven rules, action history.
- Core B, all of it: public URL, hosted database, unique PO number in the database, object storage, PDF opens from the PO page, `/health`, friendly errors, logs, secrets, `.env.example`, request journey.
- README contents listed in section 6.
- AI transcript in `/ai-session/` and a share link when the tool supports one.
- If time runs out on Part 1: Core A and Core B still live, README honest about the gap, and either a seed of 4–6 realistic POs or a simple Create PO form. Seeded POs are split across both creators, have several line items each, and each has a PDF attached.

### Scored attempt (not labelled compulsory)

- Part 1 Level 1 (8).
- Part 1 Level 2 (7).

Each level scores on its own. A missing level costs that level's marks. It does not remove the Core marks. The five server checks, the review form, and the sample-file behaviour are how L1 and L2 are scored. They live in section 5.

### Optional — no screening marks, or explicitly not required

| Item | What the brief says |
| --- | --- |
| OCR on `sample_4_garbled.pdf` | Optional. Earns no screening marks. Skipping it costs nothing if the user is told the file cannot be read automatically and can type the form by hand. A working attempt still has to pass every section 5 check, and it counts in the candidate's favour in the interview. |
| Atomic approve | Good to have, not required. A conditional update on `status = 'SUBMITTED'` is enough if it is built. |
| Private bucket with signed links | A bonus. Object storage itself is compulsory. Signed links are not a mark line. |
| Automated tests | Not required. A few tests on the checks or permission rules are a plus. |
| Demo video | Up to 3 minutes. Optional and not scored. |
| UI polish | Not scored. The UI must be clear enough to use without instructions. |
| Any particular stack, template, or auth product | Allowed. No stack scores higher. Name templates and libraries in the README. Authorization rules remain the author's. |

OCR is the item the brief tells candidates not to trade against the Core. The unreadable-file message is the required stand-in, and it is part of Part 1's extraction rules, not part of the OCR challenge.

---

## Recommended implementation priority

The order follows the brief: compulsory Core first, hello world deployed in the first 3 hours, then PDF levels. Mark weight breaks ties inside the Core. Optional OCR stays last.

1. **Public hello world on a free host that does not need a card** (start of Core B, 6 marks once the hosted database is connected). The brief says to do this in the first 3 hours, while the app is still small. Add `.env.example` with names only at the same time (2 marks), so secrets never enter git.
2. **Hosted database and `/health`.** OK only when the app can reach the database; an error status when it cannot. This is part of the 6-mark URL+database line and the 4-mark health/errors/logs line. Confirm a restart still has the data.
3. **Login, password hashing, and the four users** (4 marks). creator1, creator2, approver1, lead1. Hosted auth is allowed here. Do not postpone the authorization rules onto the provider.
4. **PO record, status field, and the database unique constraint on PO number.** Later duplicate tests depend on this constraint existing in the database, not only in application code.
5. **Server-side role and own-data checks** (9 marks, the largest single line). 401 with no login. Creators list, open, edit, and submit only their own POs. Opening another creator's PO by ID returns the chosen 403 or 404. Approvers do not edit contents. Enforce this with direct API calls.
6. **Status flow and approve/reject rules** (8 marks). DRAFT → SUBMITTED → APPROVED, or SUBMITTED → REJECTED → same PO resubmitted. Only an Approver who did not create the PO can decide. Non-approvers get 403. A rejection needs a non-empty reason. A second approve returns 400 or 409. APPROVED is final. SUBMITTED and APPROVED are locked.
7. **Action history** (4 marks). One append-only entry per submit, approve, reject, and resubmit, with who, what, server time, and any remark, shown on the PO page. No edit or delete.
8. **PDFs in object storage** (4 marks). Attach a file on create, including the seed path. The original opens from the PO page after a restart.
9. **Friendly errors and logs** (remainder of the 4-mark health/errors/logs line). Users do not see stack traces. Host logs show a timestamp and a message.
10. **README request journey and the rest of the README** (4 marks inside Core B, plus 5 for the README). Write the diagram while the upload path is fresh. Leave time to test before the deadline.
11. **AI transcript** (5 marks). Keep the session export current in `/ai-session/`. One large final commit, and a missing transcript, are both called out in the brief.
12. **Part 1 Level 1** (8 marks). One digital PDF, max 5 MB, text layer, header, date, vendor, total, all five checks, editable form, extraction method saved and shown, new PO created as DRAFT. Unreadable text layer: a clear message and manual entry, no garbage in the form.
13. **Part 1 Level 2** (7 marks). Line items in an editable table: SKU, description, quantity, unit price, line total. Then run sample 1, sample 2 (₹1,24,500 lines vs ₹1,42,500 printed total), and sample 3 (same PO number as sample 1).
14. **If step 12 will not finish:** stop PDF parsing, say so in the README, and load 4–6 sample POs with attached PDFs, or ship the Create PO form. Do not spend the remaining time on OCR.
15. **Only after 1–13 are demonstrably live:** optional OCR on sample 4, atomic approve, signed links, a few permission or maths tests, and an optional demo video.

### If the remaining time is short

Protect, in this order:

1. Live Core A (25) and live Core B (20), including the four logins.
2. README (5) and the Core B request journey (4), plus the AI transcript (5).
3. L1 before L2, because the brief says to build levels in order and L1 carries the checks.
4. The official fallback (seed or Create PO form with PDFs) before a half-wired parser.
5. Leave OCR, signed URLs, and the atomic approve until the rows above work from a public URL.

A reviewer can score a working Core with sample data. The brief says the author will still be asked how PDF reading would have been built.
