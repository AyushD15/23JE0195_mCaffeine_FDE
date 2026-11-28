# PEP Brands FDE Technical Assignment

Source: PEP Brands FDE Technical Assignment (9 pages). Sections 1–7 are the assignment. Enterprise Engineering, mCaffeine and HYPHEN.

This file records the brief. It does not add product requirements.

| Item | Detail |
| --- | --- |
| Duration | 30 hours |
| Deadline | 28-11-2026, 10:00 PM IST |
| Format | Individual |
| Cost | Free tiers only. No credit card needed. |
| Expected effort | About 30 focused hours. Deploy early and leave time for testing and the README. |
| Questions | sahil.bhatia@mcaffeine.com, owais.farooqui@mcaffeine.com, akhlesh.dixit@mcaffeine.com, kunal.wadhwani@mcaffeine.com |
| Sample files | Four PDFs, listed in section 5 of the brief and below |

Build a small, live internal web tool that replaces the inbox-and-spreadsheet Purchase Order process: login with roles, an approval workflow the server enforces, and PDF reading on top. The app must be live on the internet. A small tool that reliably solves the main pain, and that the author fully understands, is the stated goal. A large product is not expected.

Build the compulsory Core first, then add PDF reading level by level. A complete Core with no PDF reading can still score 85 out of 100.

---

## Business problem

PEP Brands runs consumer brands such as mCaffeine and HYPHEN. To make products, it buys raw materials, packaging, bottles, labels, cartons, and finished goods.

Every purchase is backed by a Purchase Order (PO). A PO records:

- what is being bought and from which vendor
- how many, at what price
- the total amount

Once a PO is approved, the company must pay for it. If the PO is wrong, the money goes wrong.

### How the work is done today

Brand teams raise POs. The Operations team handles them.

1. A PO arrives as a PDF in email.
2. An Operations Executive retypes it into a shared spreadsheet.
3. The executive sends a screenshot to Finance on WhatsApp or email.
4. Finance replies. If the rate looks wrong, the loop continues. If it is OK, the executive types "Approved" in the sheet.

POs arrive every day as PDF email attachments, in two kinds that look the same to a person:

- **Digital PDFs:** text can be selected and copied (the file has a text layer).
- **Scanned PDFs:** printed, signed, scanned back in, sometimes tilted, faint, or photographed on a phone. To a computer, this is a picture of text.

For every PO, the executive retypes by hand: PO number, date, vendor, every line item (SKU, description, quantity, unit price), and the total.

### What keeps going wrong

| Problem | What actually happens |
| --- | --- |
| Typing mistakes | ₹1,20,000 becomes ₹12,000, or quantities get swapped. Nobody checks that quantity × price = line total, or that lines add up to the PO total. Found weeks later. |
| Duplicate POs | An unsigned copy arrives first, the signed copy later, or a forwarded copy. The sheet does not know `PO-2026-001` exists, so it is entered (and sometimes paid) twice. |
| Untrusted approvals | Anyone who can edit the sheet can type "Approved", including the person who created the PO. Audit calls this a control gap. |
| No record | "Who approved this, and when?" is buried in WhatsApp, if it exists at all. Rejection reasons are lost. |
| Lost files and tools | PDFs sit in personal inboxes. An earlier script ran on one person's laptop and stopped when they were away. |

### What success looks like

1. The creator uploads a PO PDF.
2. The tool reads it in seconds for digital PDFs.
3. The tool checks whether totals add up and whether the PO is a duplicate.
4. A wrong field is highlighted and the creator fixes it.
5. The creator submits.
6. The Finance Manager decides. The decider cannot be the creator.
7. The outcome is APPROVED, or REJECTED with a reason.
8. The action is recorded with who and when.
9. The original PDF is stored safely.

The creator sees the PO number, vendor, line items, and totals already filled in.

Scans are recognised as unreadable, and the creator enters the details by hand. Reading scans with OCR is an optional challenge (section 5 of the brief). It is not a compulsory feature.

Wrong totals are highlighted. Duplicate POs are stopped. The Finance Manager approves, or rejects with a clear reason. Nobody can approve their own PO, including by calling the API directly. Every action is recorded with who and when, and the original PDF is stored safely.

### Pain mapped to the build

| The pain | What the tool does about it | Part |
| --- | --- | --- |
| Retyping POs, typing mistakes | Reads digital PDFs automatically, checks the numbers, and lets the user correct them | Part 1 |
| Duplicate POs, totals that do not add up | Catches them before a PO goes for approval | Part 1 |
| Anyone can approve, even their own PO | Login, clear roles, and approval rules enforced by the system | Core A |
| No record of who approved what, or why | An action history on every PO | Core A |
| Lost files, tools that only run on someone's laptop | A hosted app with safe file storage and errors that can be diagnosed | Core B |

---

## Users and their roles

### People in the business

| Person | Daily use | What they need |
| --- | --- | --- |
| Operations Executive (Creator) | Yes. Creates POs. Not technical. | Less typing. Mistakes caught early. A tool that reads the PDF, flags anything wrong, and lets them fix it in seconds. |
| Finance Manager (Approver) | Yes. Responsible for the money. | A clean list of POs waiting for a decision. Confidence that nothing gets approved without them, and that nobody can get around the process. |
| Leadership and Audit | Not daily users. They rely on the result. | Who did what, and when, and numbers they can trust. |

There is no separate Leadership or Audit login in the required test users.

### Required test users

Create these four users and list their logins in the README.

| User | Role | Why it exists |
| --- | --- | --- |
| creator1 | Creator | Raises POs |
| creator2 | Creator | Tests that creators cannot see each other's POs |
| approver1 | Approver | Decides POs |
| lead1 | Creator + Approver | Tests that nobody can approve their own PO |

Login is email or username plus password. The brief does not prescribe the passwords. The README must list the four logins.

Role names in the workflow rules are Creator and Approver. "Finance Manager" is the business name for the approver. "Operations Executive" is the business name for the creator.

---

## All compulsory features

Compulsory means the brief marks the part compulsory. Part 1 is scored, and each level scores on its own, and it is not labelled compulsory. OCR is optional and earns no screening marks. Those two are specified in later sections so they are not mixed into this list.

The server, not the UI, must guarantee that only the right person makes each decision and that every decision is recorded. Hiding a button is not enough. Every rule must hold when someone calls the API directly with a tool such as curl or Postman.

### Core A — login, roles, approval workflow, action history (section 3)

- Login with email or username plus password.
- Hash passwords with bcrypt or argon2.
- A hosted auth service (Supabase Auth, NextAuth, Clerk) is allowed. The authorization rules in section 3 are still the author's to write, and the README must show where they live.
- The four test users above, with logins listed in the README.
- Each PO has exactly one status. The only statuses in the flow are DRAFT, SUBMITTED, APPROVED, and REJECTED.
- The status transitions, actor rules, and lock rules in the approval section below.
- The seven server rules in the approval section below.
- An action history on every PO, shown on the PO page, append-only.

### Core B — a tool the business can depend on (section 4)

- A public deployment on a free host, still up for review. Examples named in the brief: Render, Vercel, Hugging Face Spaces. Hosts that only offer a trial credit are to be avoided, because the app must stay up until it has been reviewed.
- Deploy a "hello world" in the first 3 hours.
- A hosted database (SQL or NoSQL). Examples named: Neon, Supabase, MongoDB Atlas, Firebase. The running app's PO data is in that database. Local files or in-memory data do not satisfy this.
- PO number has a unique constraint in the database itself.
- PDFs in object storage (Supabase Storage, Cloudflare R2, S3, or similar), not on the server's disk.
- The original PDF opens again from the PO page.
- A `/health` endpoint.
- Friendly errors and useful logs.
- Secrets in environment variables, plus a `.env.example` with names only.
- A request journey in the README, from the user clicking "Upload" to the response: browser → backend → storage → database → response, with a simple architecture diagram (ASCII, Mermaid, or a photo of a sketch).

### README (section 6)

The README is compulsory, about two pages. Required contents are listed under Submission requirements.

### AI transcript (section 6)

The AI transcript is compulsory. Required contents are listed under Submission requirements. AI use is not penalised, however much is used.

### If Part 1 is not built

This path is in the brief so Core can still be reviewed without PDF reading:

- Seed 4–6 realistic sample POs, several line items each, split across both creators, with a script, or add a simple "Create PO" form.
- Attach any PDF to each seeded PO so file storage can still be shown.
- Say in the README that sample data was used and what it contains.
- The interview can still ask how PDF reading would have been built.

---

## All approval workflow rules

Each PO has exactly one status.

```
DRAFT --submit--> SUBMITTED --approve--> APPROVED (final)
                     |
                     | reject (reason required)
                     v
                 REJECTED
                     |
                     | creator edits and submits again
                     +--> SUBMITTED
```

| From | Action | By | To |
| --- | --- | --- | --- |
| DRAFT | Submit | The PO's creator | SUBMITTED |
| SUBMITTED | Approve | An Approver who did not create the PO | APPROVED |
| SUBMITTED | Reject, with a reason | An Approver who did not create the PO | REJECTED |
| REJECTED | Edit and resubmit | The PO's creator | SUBMITTED |

- Every submit, approve, reject, and resubmit writes one entry to the action history.
- A creator can edit a PO only while it is DRAFT or REJECTED.
- A SUBMITTED or APPROVED PO is locked.
- After a rejection, the creator fixes the same PO and submits it again. They do not upload a new one.
- APPROVED is final.
- The extracted PO from Part 1 is created as a DRAFT and enters this same flow.

### Rules the server must enforce

1. A request with no valid login is refused (401).
2. Only Approvers can approve or reject (403 for anyone else).
3. Nobody can approve or reject a PO they created, whatever their roles.
4. A Creator can list, open, edit, and submit only their own POs, and can edit only while the PO is DRAFT or REJECTED. Opening someone else's PO by ID must fail with 403 or 404. Either is fine. The README must say which was chosen and why.
5. Only a SUBMITTED PO can be approved or rejected. A second approve on the same PO is refused (409 or 400).
6. A rejection must include a non-empty reason.
7. Approvers see SUBMITTED POs from all creators. They do not edit PO contents.

`lead1` exists to prove rule 3: a person who is both Creator and Approver still cannot approve or reject a PO they created.

### Action history

For each submit, approve, and reject, store:

- who
- what
- the server time
- any remark

Show the history on the PO page. Entries are append-only: no edit or delete in the API or UI.

The flow section also says every resubmit writes one history entry. Resubmit is the creator's REJECTED → SUBMITTED action.

### Good to have (not required)

Make the approve step atomic, so two clicks at once cannot both succeed. A conditional update such as `UPDATE ... WHERE id = ? AND status = 'SUBMITTED'` is enough. This is not required.

---

## All PDF extraction requirements

Part 1 is an attempt, built in order, stopped wherever time runs out, with that stated in the README. Each level scores on its own. It is separate from the optional OCR challenge.

The executive's job should change from typing to reviewing.

| Level | What it does | Required output | Marks |
| --- | --- | --- | --- |
| L1 | Upload one digital PDF (max 5 MB), read the text layer, fill a review form | PO number, date, vendor, PO total; all checks in the validation section; editable form; extraction method saved and shown | 8 |
| L2 | Pull line items from digital PDFs | SKU, description, quantity, unit price, line total for every row, in an editable table | 7 |

- The extracted PO is created as a DRAFT and enters the Core A flow.
- Failed fields are highlighted in the form.
- The user can correct any value before submitting.
- The checks run again on submit, whatever the browser sent.
- Scanned POs are out of scope. Reading scanned PDFs is not required.
- If an uploaded PDF has no usable text (a scan, or a text layer that is garbled), tell the user clearly that it cannot be read automatically and let them fill in the form by hand. Do not fill the form with garbage.

### Example PO

The brief's example document:

```
PEP BRANDS
PURCHASE ORDER
PO Number : PO-2026-001          PO Date : 15-11-2026
Vendor    : ABC Industries
            Plot 14, Industrial Area, Pune

SKU     Description              Qty    Unit Price    Amount
MC-001  Body Wash 200ml          500    ₹120.00       ₹60,000.00
MC-014  Coffee Face Scrub 100g   300    ₹95.00        ₹28,500.00
HY-203  Sunscreen SPF50 50ml     200    ₹180.00       ₹36,000.00

PO TOTAL : ₹1,24,500.00
Authorised Signatory: ______________
```

Store dates as ISO `YYYY-MM-DD`. Show them as `DD-MM-YYYY`. Store money as a decimal or integer paise, never as a float.

The brief's expected JSON (line-item lines are clipped at the right edge of the PDF; the visible text is quoted as printed):

```json
{
  "po_number": "PO-2026-001",
  "po_date": "2026-11-15",
  "vendor_name": "ABC Industries",
  "line_items": [
    { "sku": "MC-001", "description": "Body Wash 200ml", "quantity": 500, "unit_price": 120.00, "line_to
    { "sku": "MC-014", "description": "Coffee Face Scrub 100g", "quantity": 300, "unit_price": 95.00, "l
    { "sku": "HY-203", "description": "Sunscreen SPF50 50ml", "quantity": 200, "unit_price": 180.00, "li
  ],
  "document_total": 124500.00,
  "calculated_total": 124500.00,
  "totals_match": true,
  "extraction_method": "text_layer"
}
```

The fields table defines the line-item amount as line total. The clipped JSON key begins `line_to`. Arithmetic of the printed rows: 500 × 120 = 60,000; 300 × 95 = 28,500; 200 × 180 = 36,000; sum = 1,24,500.

If the same PO arrives with a printed total of ₹1,42,500.00 while the lines still add up to ₹1,24,500, the tool must flag it.

### Fields

| Part | Field | Example |
| --- | --- | --- |
| Header | PO number | PO-2026-001 |
| Header | PO date | 15-11-2026 (stored as 2026-11-15) |
| Header | Vendor name | ABC Industries |
| Line item | SKU, description | MC-001, Body Wash 200ml |
| Line item | Quantity, unit price, line total | 500, ₹120.00, ₹60,000.00 |
| Footer | PO total | ₹1,24,500.00 |

The example JSON also includes `document_total`, `calculated_total`, `totals_match`, and `extraction_method`. L1 requires the extraction method to be saved and shown. The example value is `text_layer`.

### Sample files

Test with all four, and with POs made for the project.

| File | What it tests |
| --- | --- |
| sample_1_digital.pdf | A clean digital PO with several line items (L1, L2) |
| sample_2_mismatch.pdf | Lines add up to ₹1,24,500 but the printed total is ₹1,42,500 (PO maths check) |
| sample_3_resent.pdf | A re-sent copy of sample 1 with the same PO number (duplicate check) |
| sample_4_garbled.pdf | A different PO template whose text layer is garbled. Recognised as unreadable with manual entry, or read with OCR if the optional challenge is taken |

### Messiness to expect

Handle what can be handled, and list the rest in the README:

- Dates as `15-11-2026`, `15/11/2026`, `15.11.2026`, or `15 Nov 2026`. Assume day-month-year.
- Labels vary: "PO Number", "Order No.", "P.O. #".
- Descriptions that wrap onto a second line.
- Some "digital" PDFs have a garbled text layer. Check whether the text makes sense, not only how much there is.

### Using a model to read PDFs

Allowed within free limits. Use the text layer first, and run every check on the model's output. Models can invent plausible numbers. Be ready to discuss sending supplier documents to a third party.

### Optional OCR challenge

This is optional. It earns no screening marks. Skipping it costs nothing: show the "can't be read automatically" message.

- Sample file: `sample_4_garbled.pdf`.
- It looks normal on screen, but its text layer is garbage, so only OCR can read it.
- It uses a different PO template from samples 1–3: a boxed header grid, "Purchase Order No." and "Order Date" labels, an extra "Sr." column, amounts in `Rs.`, and a "Grand Total" line. A parser that attempts this file has to cope with that template too.
- If attempted, the extracted PO must still go through every check in the validation section.
- A working attempt counts in the candidate's favour in the interview.
- Either way, the interview can cover how to decide a PDF needs OCR, what mistakes OCR makes, and how the checks would catch them.
- The README must say how a readable PDF is told from an unreadable one. If OCR was attempted: how it works and where it fails. If it was not: how OCR would be added, in a few lines.

---

## All validation rules

These checks run on the server and block submit until fixed. They are specified in Part 1 (section 5). They run again on submit, whatever the browser sent.

1. **Required fields.** PO number, date, vendor, and total are present.
2. **Valid numbers.** Quantity and unit price are positive. Parse `₹1,24,500.00`, `Rs. 124500`, `INR 1,24,500`, and `124,500` to the same value.
3. **Line maths.** Quantity × unit price = line total, within ₹1.
4. **PO maths.** Sum of line totals = PO total, within ₹1. If a PO has no line items, show "Line items not checked" instead of passing silently.
5. **No duplicates.** A PO number that already exists (any status, any creator) is rejected by the database's unique constraint. The message says the number already exists, without showing whose PO it is or its contents.

Failed fields are highlighted in the form, and the user can correct any value before submitting.

The duplicate example in the brief is `PO-2026-001` entered twice (unsigned copy, then signed copy, or a forward). `sample_3_resent.pdf` is that case against sample 1.

---

## Database and storage requirements

- Hosted SQL or NoSQL. Named examples: Neon, Supabase, MongoDB Atlas, Firebase.
- PO data is not stored only in local files or only in memory.
- PO number has a unique constraint in the database itself. That constraint is what rejects a duplicate number, for any status and any creator.
- Dates are stored as ISO `YYYY-MM-DD` and shown as `DD-MM-YYYY`.
- Money is stored as a decimal or as integer paise, never as a float.
- PDFs are stored in object storage (Supabase Storage, Cloudflare R2, S3, or similar), not on the server's disk.
- The original PDF opens again from the PO page.
- A private bucket with signed links is a bonus. It is not a separate mark line.
- Action history entries are stored and are append-only. No edit or delete in the API or UI.
- L1: extraction method is saved and shown.

---

## Deployment requirements

- The app runs at a public URL with its data in a hosted database, so it keeps working when the author is away.
- Deploy a "hello world" in the first 3 hours. The brief says most deployment problems are configuration, and they are easier to fix while the app is tiny.
- Any free host. Named examples: Render, Vercel, Hugging Face Spaces.
- Avoid hosts that only offer a trial credit. The app must stay up until review.
- Free tiers only. No credit card. If a provider asks for a card, pick another.
- `/health` returns OK only when the app is up and can reach the database. It returns an error status when the database is unreachable.
- Users never see a stack trace.
- Errors are logged with a timestamp and a message that appear in the host's log viewer.
- No keys or passwords in the code or git history. Environment variables, plus a `.env.example` with names only.
- README request journey and architecture diagram, as specified under Core B.

### Free-tier behaviour named in the brief

- Render free tier sleeps when idle (first request can take 30–60 seconds), wipes local files on restart, and has 512 MB of RAM.
- Supabase free projects pause after about a week without activity. Keep the project active until there is a response, or note in the README how to resume it.
- Neon suspends compute when idle. The first query after a pause is slower and still works.

### Interview scenario to prepare for

This is preparation, not a feature to build. On Monday the Finance Manager says the Approve button is failing and 12 POs need clearing by noon. Be ready to walk through finding the cause using the health check, logs, and config.

---

## Submission requirements

Submit four things by the deadline. Commits after the deadline are not counted.

### 1. GitHub repo

- New and public.
- Named `<AdmissionNumber>_mCaffeine_FDE` (example: `22JE0456_mCaffeine_FDE`).
- Commit as you go. One large final commit tells the reviewers little.
- No secrets anywhere in the history.

### 2. Live URL and test logins

- The public URL.
- The four test logins from section 3: creator1, creator2, approver1, lead1.

### 3. AI transcript

- Build the project in one AI chat or session.
- Submit the full conversation in two forms:
  - a share link to the chat, if the tool supports one, and
  - an unedited export in `/ai-session/` in the repo (Claude Code: `/export`; Cursor: export chat; otherwise paste the whole conversation into a Markdown file).
- Start a new session only if the tool hits a usage or context limit. In that case, include every session and add one line explaining why.
- Mention inline autocomplete if it was used.
- If no AI was used, say so.
- The transcript is read to see how the problem was broken down, how the AI's output was checked, and how its mistakes were fixed. Specific prompts may be asked about in the interview.

### 4. README, about two pages

- Admission number and full name at the top.
- Live URL and test logins.
- Which Part 1 levels work, or what sample data was used and how it is loaded.
- How to run locally.
- Architecture diagram and the request journey (section 4).
- How a readable PDF is told from an unreadable one. If the optional OCR challenge was taken: how it works and where it fails. If not: how OCR would be added, in a few lines.
- The 401/403/404 choices and where each permission check lives in the code.
- Key decisions and libraries, and any starter template used.
- Known limitations and what would be done next.

A demo video of up to 3 minutes is optional and not scored. It helps if something breaks on the reviewer's side.

### FAQ constraints that bind the submission

| Topic | What the brief says |
| --- | --- |
| Stack | Any stack. No stack scores higher. The work is judged on whether it works and whether it can be explained. |
| Templates, boilerplate, UI libraries | Allowed. Name them in the README. |
| Auth service | Allowed. Section 3 authorization rules are still the author's, and the README must show where they live. |
| Automated tests | Not required. A few tests on the checks or permission rules are a plus. |
| UI appearance | Not scored. It must be clear enough to use without instructions. |
| Cannot finish | Make sure Core A and Core B are live, then be honest in the README about what is missing. |
| Something in the brief is unclear | Email the four addresses above. If that cannot wait, make a sensible assumption, write it in the README, and carry on. |
| Working with a friend | No. Individual work only. Substantially similar submissions are disqualified. |

---

## Ambiguous requirements

These are places where the brief allows a choice, or does not state a behaviour. They are not extra requirements.

1. **Opening another creator's PO by ID.** The brief allows 403 or 404. The README must say which was chosen and why.
2. **Second approve.** The brief allows 409 or 400. That sentence names a second approve. The numeric code for approve or reject when the PO is DRAFT, REJECTED, or already APPROVED is not given. The action must still be refused, because only a SUBMITTED PO can be approved or rejected.
3. **Self-approval status code.** Rule 2 assigns 403 to anyone who is not an Approver. Rule 3 (an Approver acting on a PO they created, including `lead1`) does not name a status code.
4. **Other refusals with no status code.** The brief does not name an HTTP status for an empty rejection reason, for edit or submit of a locked PO, for submit by someone who is not the PO's creator, for a failed validation check, for a duplicate PO number, for a file over 5 MB, or for a non-PDF upload.
5. **`/health` response shape.** The brief says it returns OK only when the app is up and can reach the database, and an error status when the database is unreachable. It does not name a numeric success or error code, a body schema, or whether the endpoint requires login.
6. **Approver visibility past the queue.** Rule 7 says approvers see SUBMITTED POs from all creators and do not edit PO contents. It does not say whether they can list or open DRAFT, REJECTED, or APPROVED POs.
7. **`lead1` list.** `lead1` is Creator and Approver. The brief requires that `lead1` cannot approve a PO they created. It does not spell out whether `lead1`'s list is the union of their own POs and every SUBMITTED PO.
8. **Who can open a finished PO.** Leadership and Audit need who did what and when. None of the four test users is an audit-only role. The brief does not say who can open an APPROVED or REJECTED PO besides the creator who owns it.
9. **History events.** One sentence requires one entry for every submit, approve, reject, and resubmit. The following sentence lists who, what, server time, and any remark for each submit, approve, and reject. An edit that is not a submit or resubmit is not listed as a history event. Approve does not require a remark. Reject requires a non-empty reason.
10. **When a duplicate is rejected.** Checks block submit, and the duplicate is rejected by the database unique constraint. A unique constraint runs when the PO number is inserted or changed, which can be before submit. `sample_3_resent.pdf` is a second document with the same number as sample 1.
11. **A PO with no line items.** The exact string is "Line items not checked", shown instead of passing silently. The checks section says checks block submit until fixed. The brief does not say whether zero line items blocks submit or only shows that message.
12. **"Within ₹1".** The brief does not say whether a difference of exactly ₹1 passes, or how the tolerance is applied when money is stored as paise.
13. **Money on the wire.** Storage must be a decimal or integer paise, never a float. The example JSON shows values such as `120.00` and `124500.00`. The brief does not say whether API values are rupees, decimal strings, or paise.
14. **Clipped line-total key.** In the PDF, each example line item is cut off after a key that begins `line_to`. The fields table calls that value the line total. The full key spelling is not visible in the brief's text.
15. **Address and signatory.** The example document shows "Plot 14, Industrial Area, Pune" and "Authorised Signatory". Those are not in the fields table.
16. **`extraction_method` values.** The example value is `text_layer`. The brief does not list the values for manual entry or OCR. L1 still requires the method to be saved and shown.
17. **Login details.** "Email or username" is allowed. Password values and password-strength rules are not specified. Logins must be listed in the README.
18. **Dates.** Storage is `YYYY-MM-DD`. Display is `DD-MM-YYYY`. Parsed inputs assume day-month-year. The brief does not define a month-name set beyond the example `15 Nov 2026`.
19. **Quantity type.** The examples are whole numbers. The brief says quantity and unit price are positive. It does not say whether a fractional quantity is valid, or whether the line total field has its own sign check.
20. **Parser messiness.** Variant labels, wrapped descriptions, and a garbled text layer are to be handled where possible, with the rest listed in the README. They are not a fixed case-by-case pass mark.
21. **Checks on the no-PDF fallback.** The five checks are in Part 1, on the review form and on submit. The seed-script or "Create PO" fallback does not repeat that list. Seeded POs still need an attached PDF so storage can be shown.
22. **PDF download authorization.** The original PDF opens from the PO page. A separate access rule for the file URL is not stated. A private bucket with signed links is a bonus.
23. **Server time.** History stores server time. No timezone is named.
24. **Upload limits.** L1 says one digital PDF, maximum 5 MB. The brief does not give the message or status for a second file, a non-PDF, or a file over 5 MB.
25. **Concurrent approve.** A sequential second approve must be refused (400 or 409). Stopping two simultaneous approves is the optional atomic update, not a required mark.
