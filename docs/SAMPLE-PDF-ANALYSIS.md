# Sample PDF Analysis

## Scope and evidence

This document records observations from the four supplied PDF pages and their rendered previews in `test-data/_preview/`. For samples 1–3, the embedded page text was also decoded and checked against the rendered page, including labels, table rows, and totals. Sample 4's rendered page is visually legible, but its embedded text layer consists of unrelated control/glyph characters rather than the words shown on the page; its values below are transcribed from the visible page image, not from usable text extraction.

“Observed” describes page content or text-layer behavior. “Calculated” describes arithmetic performed on the visible line values. “Expected behavior” follows `docs/ASSIGNMENT.md`, `docs/ACCEPTANCE-CHECKLIST.md`, and `docs/SCORING-PRIORITIES.md`; it is not a claim that the application already implements that behavior. No fields have been inferred from filenames.

## Summary

| File | Page/text observation | Header values visible on page | Lines | Calculated line sum | Printed total | Expected path |
| --- | --- | --- | ---: | ---: | ---: | --- |
| `sample_1_digital.pdf` | Clean digital page; usable text layer | `PO-2026-001`; `15-11-2026`; ABC Industries | 5 | ₹2,54,200.00 | ₹2,54,200.00 | Text-layer extraction; checks pass, assuming the PO number is not already in the database |
| `sample_2_mismatch.pdf` | Clean digital page; usable text layer; label/date/currency variants | `PO-2026-003`; `20.11.2026`; XYZ Cosmetics LLP | 3 | ₹1,24,500.00 | ₹1,42,500.00 | Extract, then block submit on PO-total mismatch until corrected |
| `sample_3_resent.pdf` | Clean digital page and usable text layer; visibly signed copy | `PO-2026-001`; `15 Nov 2026`; ABC Industries | 5 | ₹2,54,200.00 | ₹2,54,200.00 | Extractable, but duplicate database PO number if sample 1 has already been recorded |
| `sample_4_garbled.pdf` | Page is visually legible; embedded text layer is garbled | `PO-2026-005`; `22/11/2026`; Green Leaf Naturals | 4 | ₹1,91,400.00 | Rs. 1,91,400.00 | Without optional OCR, show unreadable-text message and allow manual entry; do not prefill garbage |

The values in the sample PDFs differ from the separate example PO in the assignment brief. In particular, the supplied sample 1 total is ₹2,54,200.00, not the brief example's ₹1,24,500.00. Use each file's own printed values for its test.

---

## 1. `sample_1_digital.pdf`

### Page layout and readability — observed

A single-page, digitally typeset PEP Brands purchase order. It has a centered company/title header, a PO number and date on one row, vendor/address and delivery/payment details, then a ruled table with `SKU`, `Description`, `Qty`, `Unit Price`, and `Amount` columns. The PO total and terms/signatory area are below the table. The text layer is readable and agrees with the rendered page. Rupee symbols render on the page; the decoded text stream represents the currency glyph separately from the digits, so extraction should be checked with a PDF library that applies font/Unicode mappings.

The description for `MC-027` wraps onto a second visual/text line. That continuation is part of the same item, not an additional row.

### Header — observed

| Field | Value |
| --- | --- |
| PO number | `PO-2026-001` |
| PO date as printed | `15-11-2026` |
| PO date in ISO form | `2026-11-15` |
| Vendor name | `ABC Industries` |
| Printed document total | `₹2,54,200.00` |

The address appears on two lines (`Plot 14, Industrial Area,` / `Bhosari, Pune 411026`), but address is not one of the required extracted PO header fields. Delivery is shown as Bhiwandi Warehouse and payment as 45 days; neither is in the required field list.

### Line items — observed and calculated

| SKU | Description | Quantity | Unit price | Printed line total | Arithmetic |
| --- | --- | ---: | ---: | ---: | --- |
| `MC-001` | Body Wash 200ml | 500 | ₹120.00 | ₹60,000.00 | 500 × 120.00 = 60,000.00 |
| `MC-014` | Coffee Face Scrub 100g | 300 | ₹95.00 | ₹28,500.00 | 300 × 95.00 = 28,500.00 |
| `HY-203` | Sunscreen SPF50 50ml | 200 | ₹180.00 | ₹36,000.00 | 200 × 180.00 = 36,000.00 |
| `MC-027` | Coffee Body Scrub with Arabica Extract and Walnut Shell 250g | 150 | ₹210.00 | ₹31,500.00 | 150 × 210.00 = 31,500.00 |
| `HY-118` | Vitamin C Face Serum 30ml | 400 | ₹245.50 | ₹98,200.00 | 400 × 245.50 = 98,200.00 |

**Calculated line sum:** ₹60,000 + ₹28,500 + ₹36,000 + ₹31,500 + ₹98,200 = **₹2,54,200.00**. This matches the printed PO total exactly.

### Extraction challenges and expected behavior

- Suitable for text-layer extraction; it should exercise L1 and L2.
- Preserve the wrapped `MC-027` description as one line item, with the continuation joined in reading order.
- Parse rupee-formatted decimal prices and Indian-style grouping in totals (for example, `₹2,54,200.00`).
- Expected checks: required fields present, positive quantity/prices, all line calculations match, and line sum equals document total. Assuming this PO number is not already present, it can be saved as a DRAFT and submitted after review.

---

## 2. `sample_2_mismatch.pdf`

### Page layout and readability — observed

A single-page digital order using the same general ruled-header/table layout as sample 1. Its PO label is `P.O. #`; the date is dotted (`20.11.2026`). The table has three rows. Unit prices and line amounts use the `INR` prefix rather than a rupee glyph. The embedded text layer is readable and confirms the full header and rows.

### Header — observed

| Field | Value |
| --- | --- |
| PO number | `PO-2026-003` |
| PO date as printed | `20.11.2026` |
| PO date in ISO form (day-month-year) | `2026-11-20` |
| Vendor name | `XYZ Cosmetics LLP` |
| Printed document total | `INR 1,42,500.00` |

The vendor address is shown as Unit 3, MIDC Taloja, Navi Mumbai 410208. Delivery is Bhiwandi Warehouse and payment is 45 days; these are not required header fields.

### Line items — observed and calculated

| SKU | Description | Quantity | Unit price | Printed line total | Arithmetic |
| --- | --- | ---: | ---: | ---: | --- |
| `MC-001` | Body Wash 200ml | 500 | INR 120.00 | INR 60,000.00 | 500 × 120.00 = 60,000.00 |
| `MC-014` | Coffee Face Scrub 100g | 300 | INR 95.00 | INR 28,500.00 | 300 × 95.00 = 28,500.00 |
| `HY-203` | Sunscreen SPF50 50ml | 200 | INR 180.00 | INR 36,000.00 | 200 × 180.00 = 36,000.00 |

**Calculated line sum:** INR 60,000 + INR 28,500 + INR 36,000 = **INR 1,24,500.00**. Each printed line total matches quantity × unit price. The document total is **INR 1,42,500.00**, so it exceeds the calculated line sum by **INR 18,000.00**.

### Extraction challenges and expected behavior

- Suitable for text-layer extraction; parser should recognize `P.O. #`, the dotted date, and `INR` currency prefix.
- The mismatch is at PO-total level; per-line arithmetic is internally consistent.
- Expected validation: show/highlight the PO-total mismatch and refuse submission while the difference exceeds the assignment's ₹1 tolerance. After the creator corrects the total (or the lines) and the server rechecks it, submission can proceed if all checks pass.
- The assignment does not specify whether a difference of exactly ₹1 passes. That tolerance edge case is listed below rather than assumed here.

---

## 3. `sample_3_resent.pdf`

### Page layout and readability — observed

A single-page digital order with the same five-row table and values as sample 1. The page includes a handwritten-style signature mark and a `SIGNED COPY` stamp. The text layer is readable. Its PO date is written with a month name, unlike sample 1's numeric date.

### Header — observed

| Field | Value |
| --- | --- |
| PO number | `PO-2026-001` |
| PO date as printed | `15 Nov 2026` |
| PO date in ISO form | `2026-11-15` |
| Vendor name | `ABC Industries` |
| Printed document total | `₹2,54,200.00` |

### Line items — observed

The five line items, quantities, prices, and line totals are the same as those listed for sample 1, including the wrapped `MC-027` description. Their calculated sum is ₹2,54,200.00, matching the printed total.

### Extraction challenges and expected behavior

- Suitable for text-layer extraction; parser should support a month-name date (`15 Nov 2026`).
- The signed stamp/signature are visual marks and do not change the required extracted fields.
- The PO number is the same as sample 1 even though this is a distinct, signed-copy PDF. If sample 1 has already been saved, the database's global unique constraint must reject this as a second PO with `PO-2026-001`, regardless of creator or current status.
- The duplicate response should say that the PO number already exists without exposing the existing PO's creator or contents. The uniqueness check may reject at create/save time; it need not wait until submit.
- Test this after sample 1 has been inserted. In an empty database, sample 3 alone is not intrinsically a duplicate.

---

## 4. `sample_4_garbled.pdf`

### Page layout and readability — observed

A visually clear, single-page order with a different boxed layout: dark masthead, three-cell header grid (`Purchase Order No.`, `Order Date`, `Currency`), side-by-side Supplier/Deliver To boxes, and a grid table with an extra `Sr.` column. The table labels are `Item Code`, `Item Description`, `Qty`, `Rate (Rs.)`, and `Amount (Rs.)`; the final amount is labeled `Grand Total`. The PDF page image is legible, but its embedded text layer contains unrelated control/glyph sequences rather than readable field text. It is not suitable for normal text-layer extraction. Automatic extraction would require OCR; OCR is optional under the assignment.

The values below are visible on the rendered page and are transcribed for test expectations. They are **not** values the current text-layer parser can obtain from this file.

### Header — visually observed

| Field | Value |
| --- | --- |
| PO number | `PO-2026-005` |
| PO date as printed | `22/11/2026` |
| PO date in ISO form (day-month-year) | `2026-11-22` |
| Vendor name | `Green Leaf Naturals` |
| Currency label | `INR (Rs.)` |
| Printed document total | `Rs. 1,91,400.00` |

### Line items — visually observed and calculated

| SKU / Item Code | Description | Quantity | Unit price | Printed line total | Arithmetic |
| --- | --- | ---: | ---: | ---: | --- |
| `HY-305` | Niacinamide Face Toner 150ml | 600 | Rs. 88.00 | Rs. 52,800.00 | 600 × 88.00 = 52,800.00 |
| `HY-311` | Ceramide Moisturiser 50g | 450 | Rs. 132.00 | Rs. 59,400.00 | 450 × 132.00 = 59,400.00 |
| `MC-042` | Coffee Lip Balm 4.5g | 1,200 | Rs. 28.50 | Rs. 34,200.00 | 1,200 × 28.50 = 34,200.00 |
| `HY-320` | Hyaluronic Sheet Mask 25ml | 1,000 | Rs. 45.00 | Rs. 45,000.00 | 1,000 × 45.00 = 45,000.00 |

**Calculated line sum:** Rs. 52,800 + Rs. 59,400 + Rs. 34,200 + Rs. 45,000 = **Rs. 1,91,400.00**. This matches the visible Grand Total.

### Extraction challenges and expected behavior

- Without OCR, identify the text layer as unusable; show the required “cannot be read automatically” guidance and allow manual form entry. Do not put garbled text into PO fields.
- If optional OCR is attempted, handle this separate template, including `Purchase Order No.`, `Order Date`, `Item Code`, the extra serial-number column, `Rate (Rs.)`, `Amount (Rs.)`, comma-grouped quantities (`1,200`, `1,000`), and `Grand Total`.
- Any OCR result remains editable and must pass all server-side validation before submit. The arithmetic above provides expected checks if OCR is implemented.
- The embedded text's length is not a sufficient readability test: this file has a substantial text stream that is still unusable as PO text.

---

## Expected sample test cases

| Test | Setup / input | Expected extraction result | Expected validation / application result |
| --- | --- | --- | --- |
| S1 — clean digital order | Upload sample 1 into an empty database | Header plus all five rows; `MC-027` description remains one row across its wrapped continuation; method `text_layer` | Line maths and total pass. Save as DRAFT; user can correct values and submit. |
| S2 — document-total mismatch | Upload sample 2 without editing | Header plus three rows; printed total INR 1,42,500.00 and calculated sum INR 1,24,500.00 | Line maths pass; PO maths fails by INR 18,000. Submit is blocked and the total mismatch is highlighted. Correct and revalidate before submit. |
| S3 — resent duplicate | First insert sample 1, then upload sample 3 | Fields are readable and match sample 1's PO number and contents; month-name date supported | Global unique PO-number constraint rejects the second record. Show a generic “PO number already exists” message; do not reveal the first PO's owner or data. |
| S4 — garbled text layer, OCR skipped | Upload sample 4 | No field values populated from garbled text; clearly report automatic reading unavailable | Offer manual entry and continue through normal DRAFT/validation workflow. OCR is not required. |
| S4-OCR — optional challenge | Upload sample 4 with OCR enabled | OCR should recognize the boxed template and four rows, then show editable results | Validate quantities, prices, line totals, and Rs. 1,91,400 Grand Total server-side; OCR errors must be correctable and cannot bypass checks. |

The assignment's unique constraint is global across statuses and creators. S3's result therefore does not depend on whether the first record is a DRAFT, SUBMITTED, REJECTED, or APPROVED PO.

## Parser and validation edge cases for automated tests

1. **Text-layer usability:** clean text versus a long but garbled stream (sample 4); avoid a character-count-only detector; preserve the manual-entry fallback.
2. **Font/Unicode decoding:** rupee glyphs in sample 1 and 3 must not be confused with digits or discarded. Confirm the parser library maps embedded fonts to Unicode.
3. **Header labels:** `PO Number`, `P.O. #`, and (if OCR is tested) `Purchase Order No.`; avoid matching a delivery/reference number as the PO number.
4. **Date formats:** `15-11-2026`, `20.11.2026`, `15 Nov 2026`, and `22/11/2026`, with day-month-year interpretation; normalize to ISO dates.
5. **Currency tokens and grouping:** `₹`, `INR`, `Rs.`, Indian grouping such as `2,54,200.00`, and conventional grouping such as `1,42,500.00`; retain decimal paise and reject malformed/ambiguous values safely.
6. **Numeric quantity parsing:** integer quantities and comma-grouped `1,200` / `1,000`; ensure commas are not treated as decimal separators.
7. **Table row association:** SKU, description, quantity, unit price/rate, and amount must stay on the same row despite whitespace/layout columns or an extra serial-number column.
8. **Wrapped text:** sample 1/3 `MC-027` description continuation joins the prior description and does not create a phantom row or absorb the next SKU.
9. **Amounts and arithmetic:** each sample line's `quantity × unit price` matches its line total; use decimal or integer-paise arithmetic, not floating-point storage.
10. **PO total comparison:** sample 1/3 totals match, sample 2 differs by ₹18,000, sample 4's visible values match; cover values inside, exactly at, and outside the ₹1 tolerance. The exact-boundary behavior is unspecified by the brief and must be chosen/documented.
11. **Duplicate behavior:** sample 1 followed by sample 3 fails the database unique constraint for `PO-2026-001`; same PO number under a different creator/status still fails; response does not leak the existing record.
12. **Missing/empty data:** missing PO number/date/vendor/total, missing line columns, empty line list (display `Line items not checked`), invalid dates, zero/negative quantities or prices.
13. **OCR template (only if attempted):** sample 4's boxed header, `Sr.` column, Rs. columns, `Grand Total`, and OCR confusions such as `0/O`, `1/I`, punctuation, and comma grouping; verify errors remain editable and all checks rerun on the server.
14. **Upload boundaries:** at/under and over the assignment's 5 MB limit, non-PDF input, malformed PDF, and a PDF with no usable text. Expected rejection codes/messages are not specified in the brief, so choose and document them.

## Implications for schema and extraction work

- Store one PO per database row with a **global unique constraint** on `po_number`; the sample 1/sample 3 pair is the duplicate regression case.
- Store `po_date` as ISO date, and money as integer paise or a database decimal type. Do not use floating-point columns for unit price, line total, or document total.
- Store line items as child rows with SKU, description, quantity, unit price, and line total. Sample 1/3 require a multiline description; sample 4 (if OCR is attempted) has comma-grouped quantities.
- Persist `extraction_method` for the draft (`text_layer` for samples 1–3, a clearly named manual-entry value for the fallback, and an OCR value only if implemented). The brief requires the method to be saved and shown but does not prescribe all method strings.
- Keep the printed document total separate from a computed line sum so sample 2's mismatch remains visible and enforceable. Recompute checks from stored/editable values on the server at submit.
- Store the original PDF in object storage and associate its key with the PO; do not rely on local files. Keep extracted values editable, and do not create garbage field values when the text layer is unusable.
- A parser should recognize layout/label variations but return uncertain or missing fields for review rather than silently inventing values. Any unsupported cases should be listed in the README.