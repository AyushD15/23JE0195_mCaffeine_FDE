import { calculateLineTotalPaise, parseMoneyToPaise, parseQuantityToThousandths } from "./money.ts";
import { validateFinancials } from "./validation.ts";

export type POInput = {
  po_number: string;
  po_date: string | null;
  vendor_name: string | null;
  document_total: string | null;
  items: Array<{
    sku: string;
    description: string;
    quantity: string;
    unit_price: string;
    line_total: string;
  }>;
};

export type POInputValidation =
  | { ok: true; value: POInput; documentTotalDecimal: string | null }
  | { ok: false; fieldErrors: Record<string, string> };

const forbiddenHeaderFields = [
  "id", "creator_id", "status", "normalized_po_number", "created_at", "updated_at",
  "pdf_storage_path", "storage_path",
];
const forbiddenItemFields = ["id", "purchase_order_id", "line_number", "created_at", "updated_at"];
const allowedItemFields = new Set(["sku", "description", "quantity", "unit_price", "line_total"]);
const allowedHeaderFields = new Set([
  "po_number", "po_date", "vendor_name", "document_total", "items", "expected_updated_at",
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isDate(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  return date.getUTCFullYear() === Number(match[1])
    && date.getUTCMonth() === Number(match[2]) - 1
    && date.getUTCDate() === Number(match[3]);
}

function decimalFromMinorUnits(value: bigint, scale: bigint): string {
  const whole = value / scale;
  const fraction = (value % scale).toString().padStart(scale === BigInt(100) ? 2 : 3, "0");
  return `${whole}.${fraction}`;
}

export function validatePOInput(input: unknown): POInputValidation {
  const errors: Record<string, string> = {};
  if (!isRecord(input)) return { ok: false, fieldErrors: { form: "invalid_request" } };

  for (const field of forbiddenHeaderFields) {
    if (Object.hasOwn(input, field)) errors[field] = "field_not_allowed";
  }
  for (const field of Object.keys(input)) {
    if (!allowedHeaderFields.has(field)) errors[field] = "field_not_allowed";
  }

  const poNumber = typeof input.po_number === "string" ? input.po_number.trim() : "";
  const poDateInput = typeof input.po_date === "string" ? input.po_date.trim() : "";
  const vendorNameInput = typeof input.vendor_name === "string" ? input.vendor_name.trim() : "";
  const documentTotal = typeof input.document_total === "string" ? input.document_total.trim() : "";

  if (!poNumber) errors.po_number = "required";
  if (poDateInput && !isDate(poDateInput)) errors.po_date = "invalid_date";
  if (input.po_date !== undefined && input.po_date !== null && typeof input.po_date !== "string") errors.po_date = "invalid_date";
  if (input.vendor_name !== undefined && input.vendor_name !== null && typeof input.vendor_name !== "string") errors.vendor_name = "invalid_text";
  if (input.document_total !== undefined && input.document_total !== null && typeof input.document_total !== "string") errors.document_total = "invalid_money";
  // Drafts may have incomplete header fields; nonblank values must still be valid.
  let totalPaise: bigint | null = null;
  if (documentTotal !== "") {
    try {
      totalPaise = parseMoneyToPaise(documentTotal);
      if (totalPaise < BigInt(0)) errors.document_total = "must_not_be_negative";
    } catch {
      errors.document_total = "invalid_money";
    }
  }

  const items: POInput["items"] = [];
  if (!Array.isArray(input.items)) {
    errors.items = "required_array";
  } else {
    input.items.forEach((rawItem, index) => {
      const prefix = `items.${index}`;
      if (!isRecord(rawItem)) {
        errors[prefix] = "invalid_line_item";
        return;
      }
      for (const field of forbiddenItemFields) {
        if (Object.hasOwn(rawItem, field)) errors[`${prefix}.${field}`] = "field_not_allowed";
      }
      for (const field of Object.keys(rawItem)) {
        if (!allowedItemFields.has(field)) errors[`${prefix}.${field}`] = "field_not_allowed";
      }
      const sku = typeof rawItem.sku === "string" ? rawItem.sku.trim() : "";
      const description = typeof rawItem.description === "string" ? rawItem.description.trim() : "";
      const quantity = typeof rawItem.quantity === "string" ? rawItem.quantity.trim() : "";
      const unitPrice = typeof rawItem.unit_price === "string" ? rawItem.unit_price.trim() : "";
      const lineTotal = typeof rawItem.line_total === "string" ? rawItem.line_total.trim() : "";
      if (!sku) errors[`${prefix}.sku`] = "required";
      if (!description) errors[`${prefix}.description`] = "required";
      try {
        if (parseQuantityToThousandths(quantity) <= BigInt(0)) errors[`${prefix}.quantity`] = "must_be_positive";
      } catch {
        errors[`${prefix}.quantity`] = "invalid_quantity";
      }
      try {
        if (parseMoneyToPaise(unitPrice) <= BigInt(0)) errors[`${prefix}.unit_price`] = "must_be_positive";
      } catch {
        errors[`${prefix}.unit_price`] = "invalid_money";
      }
      try {
        if (parseMoneyToPaise(lineTotal) < BigInt(0)) errors[`${prefix}.line_total`] = "must_not_be_negative";
      } catch {
        errors[`${prefix}.line_total`] = "invalid_money";
      }
      let normalizedQuantity = quantity;
      let normalizedUnitPrice = unitPrice;
      let normalizedLineTotal = lineTotal;
      try {
        normalizedQuantity = decimalFromMinorUnits(parseQuantityToThousandths(quantity), BigInt(1000));
      } catch {
        // The field error above carries the user-facing validation result.
      }
      try {
        normalizedUnitPrice = decimalFromMinorUnits(parseMoneyToPaise(unitPrice), BigInt(100));
      } catch {
        // The field error above carries the user-facing validation result.
      }
      try {
        normalizedLineTotal = decimalFromMinorUnits(parseMoneyToPaise(lineTotal), BigInt(100));
      } catch {
        // The field error above carries the user-facing validation result.
      }
      try {
        if (calculateLineTotalPaise(parseQuantityToThousandths(quantity), parseMoneyToPaise(unitPrice)) !== parseMoneyToPaise(lineTotal)) {
          errors[`${prefix}.line_total`] = "line_total_mismatch";
        }
      } catch {
        // Syntax and domain errors were recorded above.
      }
      items.push({
        sku,
        description,
        quantity: normalizedQuantity,
        unit_price: normalizedUnitPrice,
        line_total: normalizedLineTotal,
      });
    });
  }

  if (items.length === (Array.isArray(input.items) ? input.items.length : -1) && totalPaise !== null) {
    const financial = validateFinancials({
      lines: items.map(({ quantity, unit_price, line_total }) => ({ quantity, unitPrice: unit_price, lineTotal: line_total })),
      documentTotal,
      tolerance: null,
    });
    for (const issue of financial.fieldErrors) {
      errors[issue.field.replace("lines.", "items.").replace("unitPrice", "unit_price").replace("lineTotal", "line_total")] ??= issue.code;
    }
  }

  if (Object.keys(errors).length) return { ok: false, fieldErrors: errors };
  const parsedTotal = totalPaise;
  return {
    ok: true,
    value: {
      po_number: poNumber,
      po_date: poDateInput || null,
      vendor_name: vendorNameInput || null,
      document_total: documentTotal || null,
      items,
    },
    documentTotalDecimal: parsedTotal === null ? null : decimalFromMinorUnits(parsedTotal, BigInt(100)),
  };
}
