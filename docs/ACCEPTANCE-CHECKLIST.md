# Acceptance checklist

Source: PEP Brands FDE Technical Assignment, sections 1–7. Behaviour below is taken from the brief. Where the brief names an HTTP status, that status is required. Where it does not, the checklist says the status is not specified, and a particular code is not an acceptance requirement.

API calls (curl, Postman, or equivalent) must enforce the same rules as the UI. Hiding a button does not pass.

Statuses used here: `DRAFT`, `SUBMITTED`, `APPROVED`, `REJECTED`. Each PO has exactly one of them.

---

## Status codes the brief names

| Situation | Status |
| --- | --- |
| Request with no valid login | 401 |
| Approve or reject by anyone who is not an Approver | 403 |
| Open someone else's PO by ID | 403 or 404. Either passes. The README must say which was chosen and why. |
| A second approve of the same PO | 409 or 400. Either passes. |
| `/health` when the app is up and the database is reachable | Returns OK. Numeric code is not specified. |
| `/health` when the database is unreachable | An error status. Numeric code is not specified. |

The brief does not name a status for self-approval by an Approver, an empty rejection reason, edit or submit of a locked PO, submit by a non-creator, validation failure, a duplicate PO number, a file over 5 MB, or a non-PDF. Those cases still have required behaviour below. A specific extra status code is not required by the brief.

---

## Compulsory — login and the four users

| ID | Feature | Expected behaviour | HTTP | How to test |
| --- | --- | --- | --- | --- |
| A-01 | Login | Email or username plus password can sign in. | Not specified for success. | Sign in as each of the four users. |
| A-02 | Password storage | Passwords are hashed with bcrypt or argon2, or a hosted auth service allowed by the brief is used. Plaintext passwords are not stored as the credential. | — | Inspect the user store or the auth provider. A database row must not hold the raw password if login is implemented in the app. |
| A-03 | Hosted auth still has local authorization | If Supabase Auth, NextAuth, Clerk, or similar is used, the section 3 rules are still enforced by this app. | 401 / 403 as in the rules below. | Call approve as creator1 with a valid session. Expect 403. |
| A-04 | Test users exist | `creator1` Creator, `creator2` Creator, `approver1` Approver, `lead1` Creator + Approver. Logins are listed in the README. | — | README contains four logins. Each can sign in. |
| A-05 | No session | A request with no valid login is refused. | 401 | Call list, open, submit, approve, and reject with no cookie or token. Each returns 401. |

---

## Compulsory — own data and roles

| ID | Feature | Expected behaviour | HTTP | How to test |
| --- | --- | --- | --- | --- |
| A-06 | Creator list is own POs only | creator1's list contains creator1's POs and does not contain creator2's POs. The reverse is true for creator2. | Not specified. A successful own-list is the expected result. | Create one PO as each creator. Compare the two lists. |
| A-07 | Creator opens another creator's PO by ID | Opening someone else's PO by ID fails. | 403 or 404, consistently with the README choice. | As creator2, request creator1's PO id. |
| A-08 | Creator edits only while DRAFT or REJECTED | creator1 can change fields on their DRAFT and on their REJECTED PO. | Not specified for success. | Edit a field, save, reload. The new value is stored. |
| A-09 | Locked when SUBMITTED | The creator cannot edit PO contents while status is SUBMITTED. | Not specified. The write is refused and the stored PO is unchanged. | Submit, then attempt to change vendor or a line. Reload. Values match the pre-edit PO. |
| A-10 | Locked when APPROVED | The creator cannot edit PO contents while status is APPROVED. APPROVED is final. | Not specified. The write is refused and the stored PO is unchanged. | After approval, attempt an edit and a second submit. Status stays APPROVED. |
| A-11 | Submit only by the PO's creator | creator1 can submit creator1's DRAFT. creator2 cannot submit creator1's PO. approver1 cannot submit it. | Not specified for the refusal. | Three calls against the same DRAFT id. Only creator1 moves it to SUBMITTED. |
| A-12 | Only Approvers approve or reject | creator1 and creator2 cannot approve or reject. | 403 | As each creator, approve and reject a SUBMITTED PO they did not create. |
| A-13 | Approver cannot edit contents | approver1 sees SUBMITTED POs and cannot change PO fields. | Not specified for the write refusal. | As approver1, attempt to change quantity or total on a SUBMITTED PO. Stored contents stay the same. |
| A-14 | Approver queue | approver1 sees SUBMITTED POs from creator1 and from creator2. | Not specified for the list success. | Submit one PO from each creator. Both appear for approver1. |
| A-15 | Self-decision blocked | Nobody can approve or reject a PO they created, whatever their roles. | Not specified. Rule 2's 403 covers non-approvers. The brief does not name the code for an Approver acting on their own PO. The decision must not stick. | As lead1, create and submit a PO, then approve it and reject it. Status stays SUBMITTED. As approver1, approve a different SUBMITTED PO that lead1 did not create. That one becomes APPROVED. |
| A-16 | lead1 can decide someone else's PO | lead1 is an Approver and did not create creator1's PO, so lead1 can approve or reject it. | Not specified for success. | Submit as creator1. Decide as lead1. Status becomes APPROVED or REJECTED, and a history entry records lead1. |

---

## Compulsory — status flow

| ID | From | Action | Actor | Expected result | HTTP | How to test |
| --- | --- | --- | --- | --- | --- | --- |
| A-17 | DRAFT | Submit | That PO's creator | Status becomes SUBMITTED. One history entry is written. | Not specified for success. | Submit a DRAFT. Read status and history. |
| A-18 | SUBMITTED | Approve | An Approver who did not create it | Status becomes APPROVED. One history entry stores who, what, server time, and any remark. | Not specified for success. | approver1 approves creator1's SUBMITTED PO. |
| A-19 | SUBMITTED | Reject with a non-empty reason | An Approver who did not create it | Status becomes REJECTED. History stores the reason as the remark. | Not specified for success. | approver1 rejects with reason "Quantity does not match the quote". PO page shows that reason. |
| A-20 | SUBMITTED | Reject with an empty reason, or no reason | An Approver who did not create it | Rejection is refused. Status stays SUBMITTED. | Not specified. | Send reason `""` and omit the reason field. Both leave the PO SUBMITTED. |
| A-21 | REJECTED | Edit and resubmit | That PO's creator, on the same PO | The same PO returns to SUBMITTED. A new PO is not created. One history entry is written for the resubmit. | Not specified for success. | After A-19, change a field, submit again. PO id is unchanged. History has the original submit, the reject, and the resubmit. |
| A-22 | APPROVED | Approve again | An Approver who did not create it | Refused. Status stays APPROVED. | 409 or 400. | Approve a PO that is already APPROVED. |
| A-23 | DRAFT | Approve or reject | An Approver | Refused. Status stays DRAFT. Only a SUBMITTED PO can be approved or rejected. | Not specified. The 400/409 sentence names a second approve. | Call approve and reject on a DRAFT id. |
| A-24 | REJECTED | Approve or reject | An Approver | Refused. Status stays REJECTED. | Not specified. | Call approve and reject before the creator resubmits. |
| A-25 | SUBMITTED | Submit again | The creator | The brief does not define a second submit from SUBMITTED. The PO is locked while SUBMITTED. Contents stay unchanged. | Not specified. | Submit a PO that is already SUBMITTED. It does not fork a second PO. |
| A-26 | Any | Direct status write | Any logged-in user | A client cannot set status to APPROVED or REJECTED by editing a field and bypassing the actions. | Not specified. | Update the PO body with `"status": "APPROVED"` as creator1. Status does not become APPROVED unless the approve action was used by an eligible approver. |

---

## Compulsory — action history

| ID | Feature | Expected behaviour | HTTP | How to test |
| --- | --- | --- | --- | --- |
| A-27 | Entry contents | Each submit, approve, and reject stores who, what, the server time, and any remark. Every resubmit also writes one entry. | — | Run A-17, A-19, and A-21. The PO page shows three entries with actor, action, and time. The reject entry shows the reason. |
| A-28 | Shown on the PO page | The history is visible on the PO page to a user who is allowed to open that PO. | — | Open the PO as its creator after a full reject-and-resubmit cycle. |
| A-29 | Append-only API | History entries cannot be edited or deleted through the API. | Not specified for the refusal. The entry remains. | Attempt to update and delete a history id. Reload the PO. The original who, what, time, and remark are unchanged. |
| A-30 | Append-only UI | The UI has no edit or delete for history entries. | — | On the PO page, confirm there is no control that removes or rewrites an entry. |
| A-31 | Optional atomic approve | Not required. If implemented, two simultaneous approves of the same SUBMITTED PO cannot both succeed. A conditional update `WHERE status = 'SUBMITTED'` is the brief's suggested approach. | The losing call is a failed approve. The brief does not add a separate code for the race. | Send two approve requests at the same time. Exactly one history approve entry exists, and status is APPROVED. |

---

## Compulsory — database, files, health, errors, secrets

| ID | Feature | Expected behaviour | HTTP | How to test |
| --- | --- | --- | --- | --- |
| B-01 | Public URL | The app is reachable on the internet without the author's machine being on. | — | Open the URL from another network or after the local process is stopped. |
| B-02 | Hosted database | PO rows survive a restart of the app process. They are not stored only in memory or only on the server disk. | — | Create a PO, restart or redeploy, read it back. |
| B-03 | Unique PO number in the database | The database itself has a unique constraint on PO number. A second row with the same number is rejected by that constraint, for any status and any creator. | Not specified. | Insert a second PO with an existing number as creator2 while creator1 already has that number in DRAFT, SUBMITTED, REJECTED, and APPROVED (use different numbers per sub-case, each already taken). Each duplicate insert fails. |
| B-04 | Duplicate message | The user is told the number already exists. The response does not show whose PO it is or its contents. | Not specified. | Repeat B-03 through the app. Read the error text. |
| B-05 | Object storage | The PDF bytes are in Supabase Storage, Cloudflare R2, S3, or similar, not on the server disk. | — | Redeploy or restart (Render free tier wipes local files). The PDF still opens. |
| B-06 | PDF opens from the PO page | From a PO the user is allowed to open, the original PDF opens again. | Not specified. | Upload or attach a PDF, open the PO, open the file, confirm it is the same document. |
| B-07 | Signed links | Bonus, not required. A private bucket with signed links passes this bonus. Public object URLs are not forbidden by a mark line. | — | Only if the bonus is claimed: an unsigned anonymous URL to the object does not return the PDF, and the PO page still opens it. |
| B-08 | Health, database up | `/health` returns OK only when the app is up and can reach the database. | "OK". Numeric code not specified. | With the database reachable, request `/health`. |
| B-09 | Health, database down | `/health` returns an error status when the database is unreachable. A database outage must not look like OK. | An error status. Numeric code not specified. | Point the app at an unreachable database host, or block the database, and request `/health`. Restore the database afterward. |
| B-10 | No stack traces | A provoked failure in the UI shows a friendly error. The page does not include a stack trace. | Not specified. | Trigger a validation error and a missing-record request. Inspect the response body and the screen. |
| B-11 | Logs | The failure is logged with a timestamp and a message visible in the host's log viewer. | — | After B-10, open the host logs and find that event. |
| B-12 | Secrets | No keys or passwords in the source or in git history. Configuration is by environment variables. | — | Search the repo and history for the live database URL, storage keys, and user passwords. |
| B-13 | `.env.example` | The file lists variable names only. It does not contain real secrets. | — | Open `.env.example` and compare names to the variables the app reads. |
| B-14 | Money storage | Money is stored as a decimal or as integer paise, never as a float. | — | Inspect the column or document type used for unit price, line total, and PO total. |
| B-15 | Date storage and display | Dates are stored as `YYYY-MM-DD` and shown as `DD-MM-YYYY`. | — | Store 15 Nov 2026. Persisted value is `2026-11-15`. The PO page shows `15-11-2026`. |

---

## Part 1 — required only for the levels that are attempted

Part 1 is scored per level. It is not labelled compulsory. If a level is not built, the README says so, and the fallback in S-01 applies. OCR is not part of L1 or L2.

The extracted PO is created as `DRAFT` and then follows Core A.

### Level 1 — header, total, checks, review form (8 marks)

| ID | Feature | Expected behaviour | HTTP | How to test |
| --- | --- | --- | --- | --- |
| P-01 | Upload one digital PDF, max 5 MB | A digital PDF at or under 5 MB is accepted for reading. | Not specified for success or for a file over 5 MB. | Upload `sample_1_digital.pdf`. |
| P-02 | Text layer | L1 reads the text layer of a digital PDF. | — | On sample 1, the review form is filled from the file without hand typing. |
| P-03 | Header and total | The form shows PO number, date, vendor, and PO total. | — | Compare the form with sample 1's printed header and total. |
| P-04 | Editable form | The creator can change any extracted value before submit. | — | Change the vendor, save or keep the draft, and see the corrected value. |
| P-05 | Extraction method | The method is saved and shown. The brief's example value for a text-layer read is `text_layer`. | — | After sample 1, the PO page or review form shows the method. Reload and confirm it was stored. |
| P-06 | Created as DRAFT | A new extracted PO starts as DRAFT. | — | Immediately after upload, status is DRAFT and it is not in the approver queue until submit. |
| P-07 | Unreadable PDF | A scan, or a PDF whose text layer is garbled, is not filled with garbage. The user is told clearly that it cannot be read automatically and can fill the form by hand. | Not specified. | Upload `sample_4_garbled.pdf` when OCR is not implemented. The form is empty or untouched, and the message is shown. Typing by hand still creates a DRAFT. |
| P-08 | sample_1_digital.pdf | Clean digital PO with several line items. L1 must at least produce header, date, vendor, and total. | — | Upload sample 1 and compare to the document. |

### Level 2 — line items (7 marks)

| ID | Feature | Expected behaviour | HTTP | How to test |
| --- | --- | --- | --- | --- |
| P-09 | Line table | Every row has SKU, description, quantity, unit price, and line total, in an editable table. | — | Upload `sample_1_digital.pdf`. Each printed row appears and each cell can be corrected. |
| P-10 | Example arithmetic | For the brief's example rows: MC-001 500 × 120.00 = 60,000.00; MC-014 300 × 95.00 = 28,500.00; HY-203 200 × 180.00 = 36,000.00; PO total 1,24,500.00. | — | Use the example PO or sample 1 if it matches that document. `totals_match` is true when the printed total equals the sum. |

### Checks — server-side, on submit, even if the browser already checked

Failed fields are highlighted. Submit stays blocked until the failing check is fixed. The same checks run again on submit, whatever the browser sent.

| ID | Rule | Expected behaviour | HTTP | How to test |
| --- | --- | --- | --- | --- |
| V-01 | Required fields | PO number, date, vendor, and total must be present. | Not specified. Submit does not move the PO to SUBMITTED. The missing field is highlighted. | Clear each of the four fields in turn and submit. Restore them and submit. Only the complete form reaches SUBMITTED. |
| V-02 | Positive numbers | Quantity and unit price must be positive. | Not specified. Submit is blocked and the field is highlighted. | Submit quantity 0, quantity -1, unit price 0, and unit price -5. Each is refused. |
| V-03 | Money parsing | `₹1,24,500.00`, `Rs. 124500`, `INR 1,24,500`, and `124,500` are the same value. | — | Enter the PO total in each of the four forms, with the same line totals summing to 124500. Each submission treats the total as 124500. |
| V-04 | Line maths, exact | quantity × unit price = line total. | Submit allowed when the rest of the checks pass. | 500 × 120.00 with line total 60000. |
| V-05 | Line maths, within ₹1 | A difference within ₹1 passes. A larger difference is highlighted and blocks submit. | Not specified for the failure. Whether a difference of exactly ₹1 passes is not stated in the brief. | Line total off by a few paise inside ₹1, then off by ₹2. The ₹2 case stays DRAFT or REJECTED and does not become SUBMITTED. |
| V-06 | PO maths | Sum of line totals equals the PO total, within ₹1. | Not specified for the failure. | Set lines to sum to 124500 and the PO total to 124500. Submit is allowed if other checks pass. |
| V-07 | sample_2_mismatch.pdf | Lines add up to ₹1,24,500 and the printed total is ₹1,42,500. The tool flags the mismatch. | Submit is blocked while the totals disagree by more than ₹1. | Upload sample 2. Do not hand-fix it. Submit. Status does not become SUBMITTED. The failing total is highlighted. Correct the total to the line sum and submit. Status becomes SUBMITTED. |
| V-08 | No line items | Show the exact text "Line items not checked" instead of passing silently. | Not specified. The brief does not say whether this message alone blocks submit. | Save a PO with header fields and zero line rows. The screen shows "Line items not checked". It does not show a silent pass. |
| V-09 | Duplicate on submit / save | An existing PO number, any status, any creator, is rejected by the database unique constraint. Message says the number already exists and does not reveal the owner or the other PO's contents. | Not specified. | With `PO-2026-001` already stored, upload `sample_3_resent.pdf` as the other creator. The new PO is not stored as a second payable record. |
| V-10 | Checks cannot be skipped by the client | A crafted submit body that skips the UI still fails the same checks. | Not specified. Status unchanged on failure. | As the creator, POST a submit payload whose quantity × unit price does not equal the line total, and one whose line sum does not equal the PO total. |
| V-11 | Highlight and correct | The user can correct any value and then submit. | Success status not specified. | Fail V-07, edit the highlighted total, submit, and reach SUBMITTED. |

### Messiness the brief tells the author to handle where possible

These are not a closed pass/fail matrix. What is not handled is listed in the README.

| ID | Input | Expected behaviour | How to test |
| --- | --- | --- | --- |
| V-12 | Dates `15-11-2026`, `15/11/2026`, `15.11.2026`, `15 Nov 2026` | Day-month-year. Stored as `2026-11-15`. Shown as `15-11-2026`. | Parse each form on a PO you create. Record any form the README says is not handled. |
| V-13 | Labels "PO Number", "Order No.", "P.O. #" | Header extraction still finds the PO number when that variant is handled. | Try one PDF per label, or document the gap in the README. |
| V-14 | Description wraps onto a second line | The description is one line item, not a broken extra row, when that case is handled. | Use a wrapped description. If it splits, list it under known limitations. |
| V-15 | Garbled text layer that still contains a lot of text | Usability of the text is checked, not only the amount of text. Garbage is not written into the form. | `sample_4_garbled.pdf` without OCR. P-07 applies. |

### Optional OCR — not an acceptance requirement

Skipping OCR passes the assignment's screening rules. The required behaviour when it is skipped is P-07.

| ID | If OCR is attempted | Expected behaviour | How to test |
| --- | --- | --- | --- |
| O-01 | `sample_4_garbled.pdf` | The file looks normal and its text layer is garbage. OCR reads the page image. | Confirm a text-layer read is not used as if it were valid. |
| O-02 | Different template | Boxed header grid, labels "Purchase Order No." and "Order Date", an extra "Sr." column, amounts in `Rs.`, and a "Grand Total" line. | The extracted header, total, and lines follow that template. |
| O-03 | Same checks | The OCR result still goes through V-01 through V-11. | Submit an uncorrected OCR result that fails maths. Submit is blocked. |
| O-04 | README | How OCR works and where it fails. | Read the README. If OCR was not built, the README instead says how OCR would be added, in a few lines, and how a readable PDF is told from an unreadable one. |

---

## Submission checks

| ID | Item | Expected |
| --- | --- | --- |
| S-01 | Part 1 not finished | Core A and Core B are live. README is honest about what is missing. Either 4–6 realistic sample POs (several line items each, split across both creators) loaded by a script, or a simple Create PO form. Each seeded PO has a PDF attached. README says sample data was used and what it contains. |
| S-02 | Repo | New public GitHub repo named `<AdmissionNumber>_mCaffeine_FDE`. History has more than one large last-minute commit. No secrets in history. Commits after 28-11-2026, 10:00 PM IST are not counted. |
| S-03 | Live URL and logins | Submitted with the four test logins. |
| S-04 | AI transcript | Full conversation: a share link if the tool supports one, and an unedited export in `/ai-session/`. Extra sessions only for a usage or context limit, each with one line explaining why. Inline autocomplete mentioned if used. If no AI was used, the README or transcript says so. |
| S-05 | README | About two pages. Admission number and full name at the top. Live URL and test logins. Which Part 1 levels work, or the sample-data note. How to run locally. Architecture diagram and request journey: browser → backend → storage → database → response. Readable versus unreadable PDF, plus OCR as in O-04. 401/403/404 choices and where each permission check lives. Key decisions, libraries, and any starter template. Known limitations and what would be done next. |
| S-06 | Individual work | One author. Substantially similar submissions are disqualified. |
| S-07 | Demo video | Optional, up to 3 minutes, not scored. |
| S-08 | UI | Not scored for looks. A reviewer can complete upload or create, correct, submit, approve, and reject without separate instructions. |
| S-09 | Tests | Not required. A few tests on the checks or the permission rules are a plus. |
