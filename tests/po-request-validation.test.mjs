import assert from "node:assert/strict";
import { validatePOInput } from "../lib/po/request-validation.ts";

let passed = 0;
function test(name, run) {
  run();
  passed += 1;
  process.stdout.write(`ok ${passed} - ${name}\n`);
}

const valid = {
  po_number: "  TEST-4C-VALID  ",
  po_date: "2026-11-28",
  vendor_name: " Example Vendor ",
  document_total: "INR 142,500.00",
  items: [
    { sku: "SKU-1", description: "Sample item", quantity: "1.125", unit_price: "₹100.00", line_total: "₹112.50" },
  ],
};

test("accepts valid fields and normalizes exact values for NUMERIC RPC inputs", () => {
  const result = validatePOInput(valid);
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.value.po_number, "TEST-4C-VALID");
  assert.equal(result.value.vendor_name, "Example Vendor");
  assert.equal(result.documentTotalDecimal, "142500.00");
  assert.equal(result.value.items[0].quantity, "1.125");
  assert.equal(result.value.items[0].unit_price, "100.00");
});

test("rejects malformed date, missing PO number, invalid money and invalid quantity while allowing incomplete draft headers", () => {
  const result = validatePOInput({
    po_number: "", po_date: "2026-02-30", vendor_name: " ", document_total: "1.001",
    items: [{ sku: "", description: " ", quantity: "0", unit_price: "-1.00", line_total: "bad" }],
  });
  assert.equal(result.ok, false);
  if (result.ok) return;
  for (const field of ["po_number", "po_date", "document_total", "items.0.sku", "items.0.description", "items.0.quantity", "items.0.unit_price", "items.0.line_total"]) {
    assert.ok(result.fieldErrors[field], `expected error for ${field}`);
  }
  const incomplete = validatePOInput({ po_number: "DRAFT-1", po_date: "", vendor_name: " ", document_total: "", items: [] });
  assert.equal(incomplete.ok, true);
  if (incomplete.ok) assert.equal(incomplete.value.vendor_name, null);
});

test("rejects protected client-controlled fields and unknown line-item columns", () => {
  const result = validatePOInput({ ...valid, status: "APPROVED", creator_id: "spoof", items: [{ ...valid.items[0], line_number: 88 }] });
  assert.equal(result.ok, false);
  if (result.ok) return;
  assert.equal(result.fieldErrors.status, "field_not_allowed");
  assert.equal(result.fieldErrors.creator_id, "field_not_allowed");
  assert.equal(result.fieldErrors["items.0.line_number"], "field_not_allowed");
});

test("permits a document-total mismatch to remain a valid draft input", () => {
  const result = validatePOInput({
    po_number: "TEST-4C-MISMATCH", po_date: "2026-11-20", vendor_name: "XYZ Cosmetics LLP",
    document_total: "INR 1,42,500.00",
    items: [
      { sku: "MC-001", description: "Body Wash 200ml", quantity: "500", unit_price: "120.00", line_total: "60,000.00" },
      { sku: "MC-014", description: "Coffee Face Scrub 100g", quantity: "300", unit_price: "95.00", line_total: "28,500.00" },
      { sku: "HY-203", description: "Sunscreen SPF50 50ml", quantity: "200", unit_price: "180.00", line_total: "36,000.00" },
    ],
  });
  assert.equal(result.ok, true);
  if (result.ok) assert.equal(result.documentTotalDecimal, "142500.00");
});

test("permits a greater-than-one-rupee document mismatch in draft input", () => {
  const result = validatePOInput({
    po_number: "TEST-5-DRAFT-OVER-TOLERANCE", po_date: "2026-11-28", vendor_name: "Example Vendor",
    document_total: "101.01",
    items: [{ sku: "SKU-1", description: "One hundred rupees", quantity: "1.000", unit_price: "100.00", line_total: "100.00" }],
  });
  assert.equal(result.ok, true);
  if (result.ok) assert.equal(result.documentTotalDecimal, "101.01");
});

test("rejects invalid line arithmetic but still accepts the correct half-up paise result", () => {
  const invalid = validatePOInput({
    po_number: "TEST-4C-LINE-MATH", po_date: "2026-11-28", vendor_name: "Example",
    document_total: "2.00",
    items: [{ sku: "SKU-1", description: "Half paise", quantity: "0.005", unit_price: "1.00", line_total: "0.00" }],
  });
  assert.equal(invalid.ok, false);
  if (!invalid.ok) assert.equal(invalid.fieldErrors["items.0.line_total"], "line_total_mismatch");

  const rounded = validatePOInput({
    po_number: "TEST-4C-ROUND", po_date: "2026-11-28", vendor_name: "Example",
    document_total: "2.00",
    items: [{ sku: "SKU-1", description: "Half paise", quantity: "0.005", unit_price: "1.00", line_total: "0.01" }],
  });
  assert.equal(rounded.ok, true);
});

test("allows zero lines so the draft can show Line items not checked", () => {
  const result = validatePOInput({
    po_number: "TEST-4C-ZERO-LINES", po_date: "2026-11-28", vendor_name: "Example", document_total: "0.00", items: [],
  });
  assert.equal(result.ok, true);
  if (result.ok) assert.deepEqual(result.value.items, []);
});

process.stdout.write(`\n${passed} PO request validation tests passed\n`);
