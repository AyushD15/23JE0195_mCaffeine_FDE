import assert from "node:assert/strict";
import {
  calculateLineTotalPaise,
  formatINR,
  parseMoneyToPaise,
  parseQuantityToThousandths,
} from "../lib/po/money.ts";
import { validateFinancials } from "../lib/po/validation.ts";

const RUPEE = 100n;
const ONE_RUPEE_INCLUSIVE = { paise: RUPEE, inclusive: true };
let passed = 0;
function test(name, run) {
  run();
  passed += 1;
  process.stdout.write(`ok ${passed} - ${name}\n`);
}

test("parses supported rupee formats exactly", () => {
  for (const value of ["₹1,24,500.00", "Rs. 124500", "INR 1,24,500", "124,500"]) {
    assert.equal(parseMoneyToPaise(value), 12_450_000n);
  }
  assert.equal(formatINR(25_420_000n), "₹2,54,200.00");
});

test("rejects malformed money, excessive precision, and numeric inputs", () => {
  for (const value of ["", "12,34", "1.001", "₹ 1,2,34.00", "abc", "1,000.000"]) {
    assert.throws(() => parseMoneyToPaise(value));
  }
  assert.throws(() => parseMoneyToPaise(1.25));
  assert.equal(parseMoneyToPaise("999999999999.99"), 99_999_999_999_999n);
  assert.throws(() => parseMoneyToPaise("1000000000000.00"));
});

test("requires positive quantities and unit prices", () => {
  assert.throws(() => calculateLineTotalPaise(0n, 100n));
  assert.throws(() => calculateLineTotalPaise(-1000n, 100n));
  assert.throws(() => calculateLineTotalPaise(1000n, 0n));
  assert.throws(() => calculateLineTotalPaise(1000n, -1n));
  assert.equal(parseQuantityToThousandths("0"), 0n);
  assert.equal(parseQuantityToThousandths("-1"), -1000n);
});

test("supports exact decimal quantities to schema precision", () => {
  assert.equal(parseQuantityToThousandths("1.125"), 1125n);
  assert.equal(parseQuantityToThousandths("1,200.5"), 1_200_500n);
  assert.throws(() => parseQuantityToThousandths("1.0001"));
  assert.equal(parseQuantityToThousandths("999999999.999"), 999_999_999_999n);
  assert.throws(() => parseQuantityToThousandths("1000000000.000"));
  assert.equal(calculateLineTotalPaise(1125n, 100n), 113n); // 1.125 × ₹1.00, half up to paise
});

test("calculates sample 1 line arithmetic and printed total", () => {
  const lines = [
    { quantity: "500", unitPrice: "₹120.00", lineTotal: "₹60,000.00" },
    { quantity: "300", unitPrice: "₹95.00", lineTotal: "₹28,500.00" },
    { quantity: "200", unitPrice: "₹180.00", lineTotal: "₹36,000.00" },
    { quantity: "150", unitPrice: "₹210.00", lineTotal: "₹31,500.00" },
    { quantity: "400", unitPrice: "₹245.50", lineTotal: "₹98,200.00" },
  ];
  const result = validateFinancials({
    lines,
    documentTotal: "₹2,54,200.00",
    tolerance: ONE_RUPEE_INCLUSIVE,
  });
  assert.deepEqual(result.calculatedLineTotalsPaise, [6_000_000n, 2_850_000n, 3_600_000n, 3_150_000n, 9_820_000n]);
  assert.equal(result.sumLineTotalsPaise, 25_420_000n);
  assert.equal(result.documentDifferencePaise, 0n);
  assert.equal(result.documentTotalWithinTolerance, true);
  assert.deepEqual(result.fieldErrors, []);
  assert.deepEqual(result.arithmeticIssues, []);
});

test("keeps printed document total distinct and reports sample 2 ₹18,000 mismatch", () => {
  const result = validateFinancials({
    lines: [
      { quantity: "500", unitPrice: "INR 120.00", lineTotal: "INR 60,000.00" },
      { quantity: "300", unitPrice: "INR 95.00", lineTotal: "INR 28,500.00" },
      { quantity: "200", unitPrice: "INR 180.00", lineTotal: "INR 36,000.00" },
    ],
    documentTotal: "INR 1,42,500.00",
    tolerance: ONE_RUPEE_INCLUSIVE,
  });
  assert.equal(result.sumLineTotalsPaise, 12_450_000n);
  assert.equal(result.printedDocumentTotalPaise, 14_250_000n);
  assert.equal(result.documentDifferencePaise, 1_800_000n);
  assert.equal(formatINR(result.documentDifferencePaise), "₹18,000.00");
  assert.equal(result.documentTotalWithinTolerance, false);
  assert.deepEqual(result.fieldErrors, []);
  assert.deepEqual(result.arithmeticIssues, [{ field: "documentTotal", code: "document_total_mismatch" }]);
});

test("reports mismatches while leaving DRAFT save policy to the caller", () => {
  const result = validateFinancials({
    lines: [{ quantity: "1", unitPrice: "100.00", lineTotal: "98.00" }],
    documentTotal: "98.00",
    tolerance: ONE_RUPEE_INCLUSIVE,
  });
  assert.deepEqual(result.fieldErrors, []);
  assert.deepEqual(result.arithmeticIssues.map(({ code }) => code), ["line_total_mismatch"]);
  assert.equal(result.documentTotalWithinTolerance, true);
  // This result is diagnostics only. No save/submit API exists in this milestone.
});

test("does not silently pass arithmetic when tolerance is unresolved", () => {
  const result = validateFinancials({
    lines: [{ quantity: "1", unitPrice: "1.00", lineTotal: "0.50" }],
    documentTotal: "0.50",
    tolerance: null,
  });
  assert.equal(result.lineMathWithinTolerance[0], null);
  assert.equal(result.documentTotalWithinTolerance, null);
  assert.deepEqual(result.fieldErrors, []);
  assert.deepEqual(result.arithmeticIssues, []);
});

test("marks zero-line POs as not checked rather than passing line arithmetic", () => {
  const result = validateFinancials({
    lines: [], documentTotal: "1.00", tolerance: { paise: RUPEE, inclusive: false },
  });
  assert.equal(result.lineItemsStatus, "not_checked");
  assert.equal(result.sumLineTotalsPaise, null);
  assert.equal(result.documentTotalWithinTolerance, null);
});

process.stdout.write(`\n${passed} financial tests passed\n`);
