import { validateFinancials } from "./validation.ts";

type Header = { po_number: string | null; po_date: string | null; vendor_name: string | null; document_total: string | number | null };
type Line = { sku: string; description: string; quantity: string | number; unit_price: string | number; line_total: string | number };

export function validatePOForSubmission(header: Header, lines: Line[]) {
  const fieldErrors: Record<string, string> = {};
  if (!header.po_number?.trim()) fieldErrors.po_number = "required";
  if (!header.po_date) fieldErrors.po_date = "required";
  if (!header.vendor_name?.trim()) fieldErrors.vendor_name = "required";
  if (header.document_total === null || String(header.document_total).trim() === "") fieldErrors.document_total = "required";
  if (!lines.length) fieldErrors.items = "Line items not checked";
  if (Object.keys(fieldErrors).length) return { ok: false as const, fieldErrors };

  const financialLines = lines.map((line) => ({ quantity: String(line.quantity), unitPrice: String(line.unit_price), lineTotal: String(line.line_total) }));
  const exactLineResult = validateFinancials({
    lines: financialLines,
    documentTotal: String(header.document_total),
    tolerance: { paise: BigInt(0), inclusive: true },
  });
  const documentResult = validateFinancials({
    lines: financialLines,
    documentTotal: String(header.document_total),
    tolerance: { paise: BigInt(100), inclusive: true },
  });
  for (const error of exactLineResult.fieldErrors) fieldErrors[error.field] = error.code;
  for (const error of exactLineResult.arithmeticIssues) if (error.field !== "documentTotal") fieldErrors[error.field] = error.code;
  for (const error of documentResult.arithmeticIssues) if (error.field === "documentTotal") fieldErrors.documentTotal = error.code;
  return Object.keys(fieldErrors).length ? { ok: false as const, fieldErrors } : { ok: true as const };
}
