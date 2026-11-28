import {
  calculateLineTotalPaise,
  parseMoneyToPaise,
  parseQuantityToThousandths,
} from "./money.ts";

export type FinancialLineInput = {
  quantity: string;
  unitPrice: string;
  lineTotal: string;
};

export type FinancialValidationInput = {
  lines: FinancialLineInput[];
  documentTotal: string;
  /** Null means the assignment's tolerance policy has not yet been configured. */
  tolerance: { paise: bigint; inclusive: boolean } | null;
};

export type FieldError = { field: string; code: string };

export type FinancialValidationResult = {
  /** Invalid syntax/domain values that cannot be saved as a valid draft field. */
  fieldErrors: FieldError[];
  /** Arithmetic differences are review diagnostics; they do not block DRAFT saves. */
  arithmeticIssues: FieldError[];
  lineItemsStatus: "checked" | "not_checked";
  calculatedLineTotalsPaise: Array<bigint | null>;
  sumLineTotalsPaise: bigint | null;
  printedDocumentTotalPaise: bigint | null;
  documentDifferencePaise: bigint | null;
  lineMathWithinTolerance: Array<boolean | null>;
  documentTotalWithinTolerance: boolean | null;
};

function withinTolerance(
  difference: bigint,
  tolerance: FinancialValidationInput["tolerance"],
): boolean | null {
  if (tolerance === null) return null;
  if (tolerance.paise < BigInt(0)) throw new RangeError("Tolerance cannot be negative");
  const absoluteDifference = difference < BigInt(0) ? -difference : difference;
  return tolerance.inclusive
    ? absoluteDifference <= tolerance.paise
    : absoluteDifference < tolerance.paise;
}

/**
 * Validate financial fields for save/review. It reports mismatches but does not
 * decide whether saving a DRAFT is allowed; submit policy can block later.
 */
export function validateFinancials(
  input: FinancialValidationInput,
): FinancialValidationResult {
  const fieldErrors: FieldError[] = [];
  const arithmeticIssues: FieldError[] = [];
  const calculatedLineTotalsPaise: Array<bigint | null> = [];
  const lineMathWithinTolerance: Array<boolean | null> = [];
  let sumLineTotalsPaise = BigInt(0);
  let allLineTotalsValid = true;

  input.lines.forEach((line, index) => {
    const prefix = `lines.${index}`;
    let quantity: bigint | null = null;
    let unitPrice: bigint | null = null;
    let printedLineTotal: bigint | null = null;

    try {
      quantity = parseQuantityToThousandths(line.quantity);
      if (quantity <= BigInt(0)) fieldErrors.push({ field: `${prefix}.quantity`, code: "must_be_positive" });
    } catch {
      fieldErrors.push({ field: `${prefix}.quantity`, code: "invalid_quantity" });
    }
    try {
      unitPrice = parseMoneyToPaise(line.unitPrice);
      if (unitPrice <= BigInt(0)) fieldErrors.push({ field: `${prefix}.unitPrice`, code: "must_be_positive" });
    } catch {
      fieldErrors.push({ field: `${prefix}.unitPrice`, code: "invalid_money" });
    }
    try {
      printedLineTotal = parseMoneyToPaise(line.lineTotal);
      if (printedLineTotal < BigInt(0)) fieldErrors.push({ field: `${prefix}.lineTotal`, code: "must_not_be_negative" });
    } catch {
      fieldErrors.push({ field: `${prefix}.lineTotal`, code: "invalid_money" });
      allLineTotalsValid = false;
    }

    if (quantity !== null && quantity > BigInt(0) && unitPrice !== null && unitPrice > BigInt(0)) {
      const calculated = calculateLineTotalPaise(quantity, unitPrice);
      calculatedLineTotalsPaise.push(calculated);

      if (printedLineTotal !== null && printedLineTotal >= BigInt(0)) {
        const difference = printedLineTotal - calculated;
        const matches = withinTolerance(difference, input.tolerance);
        lineMathWithinTolerance.push(matches);
        if (matches === false) arithmeticIssues.push({ field: `${prefix}.lineTotal`, code: "line_total_mismatch" });
      } else {
        lineMathWithinTolerance.push(null);
      }
    } else {
      calculatedLineTotalsPaise.push(null);
      lineMathWithinTolerance.push(null);
    }

    if (printedLineTotal !== null && printedLineTotal >= BigInt(0)) {
      sumLineTotalsPaise += printedLineTotal;
    } else {
      allLineTotalsValid = false;
    }
  });

  let printedDocumentTotalPaise: bigint | null = null;
  try {
    printedDocumentTotalPaise = parseMoneyToPaise(input.documentTotal);
    if (printedDocumentTotalPaise < BigInt(0)) {
      fieldErrors.push({ field: "documentTotal", code: "must_not_be_negative" });
    }
  } catch {
    fieldErrors.push({ field: "documentTotal", code: "invalid_money" });
  }

  const hasLines = input.lines.length > 0;
  const documentDifferencePaise =
    hasLines && allLineTotalsValid && printedDocumentTotalPaise !== null
      ? printedDocumentTotalPaise - sumLineTotalsPaise
      : null;
  const documentTotalWithinTolerance =
    documentDifferencePaise === null
      ? null
      : withinTolerance(documentDifferencePaise, input.tolerance);

  if (documentTotalWithinTolerance === false) {
    arithmeticIssues.push({ field: "documentTotal", code: "document_total_mismatch" });
  }

  return {
    fieldErrors,
    arithmeticIssues,
    lineItemsStatus: hasLines ? "checked" : "not_checked",
    calculatedLineTotalsPaise,
    sumLineTotalsPaise: hasLines && allLineTotalsValid ? sumLineTotalsPaise : null,
    printedDocumentTotalPaise,
    documentDifferencePaise,
    lineMathWithinTolerance,
    documentTotalWithinTolerance,
  };
}
