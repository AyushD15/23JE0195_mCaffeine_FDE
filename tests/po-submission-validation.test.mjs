import assert from "node:assert/strict";
import { validatePOForSubmission } from "../lib/po/submission-validation.ts";

const header = { po_number: "PO-1", po_date: "2026-11-28", vendor_name: "Vendor", document_total: "101.00" };
const line = { sku: "SKU", description: "Item", quantity: "1.000", unit_price: "100.00", line_total: "100.00" };
let count = 0;
function test(name, fn) { fn(); count++; console.log(`ok ${count} - ${name}`); }

test("allows exactly inclusive one rupee document-total difference", () => assert.equal(validatePOForSubmission(header, [line]).ok, true));
test("rejects document difference greater than one rupee", () => {
  const result = validatePOForSubmission({ ...header, document_total: "101.01" }, [line]);
  assert.equal(result.ok, false);
  if (!result.ok) assert.equal(result.fieldErrors.documentTotal, "document_total_mismatch");
});
test("requires at least one line and displays exact required message", () => {
  const result = validatePOForSubmission(header, []);
  assert.equal(result.ok, false);
  if (!result.ok) assert.equal(result.fieldErrors.items, "Line items not checked");
});
test("retains exact individual line arithmetic", () => {
  const result = validatePOForSubmission(header, [{ ...line, line_total: "99.99" }]);
  assert.equal(result.ok, false);
  if (!result.ok) assert.equal(result.fieldErrors["lines.0.lineTotal"], "line_total_mismatch");
});
test("requires complete header fields for submission", () => {
  const result = validatePOForSubmission({ ...header, po_date: null, vendor_name: "", document_total: null }, [line]);
  assert.equal(result.ok, false);
  if (!result.ok) assert.deepEqual(Object.keys(result.fieldErrors), ["po_date", "vendor_name", "document_total"]);
});
console.log(`\n${count} PO submission validation tests passed`);
