"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { formatINR, parseMoneyToPaise, parseQuantityToThousandths, calculateLineTotalPaise } from "@/lib/po/money";
import { validateFinancials } from "@/lib/po/validation";

export type POFormLine = {
  sku: string;
  description: string;
  quantity: string;
  unit_price: string;
  line_total: string;
};

export type POFormValues = {
  po_number: string;
  po_date: string;
  vendor_name: string;
  document_total: string;
  items: POFormLine[];
};

type POFormProps = {
  mode: "create" | "edit";
  id?: string;
  expectedUpdatedAt?: string;
  initialValues?: POFormValues;
};

const blankLine = (): POFormLine => ({ sku: "", description: "", quantity: "", unit_price: "", line_total: "" });
const emptyValues: POFormValues = { po_number: "", po_date: "", vendor_name: "", document_total: "", items: [] };

function fieldLabel(field: string): string {
  const labels: Record<string, string> = {
    required: "This field is required.",
    invalid_date: "Enter a valid date.",
    invalid_money: "Enter an amount with up to two decimal places.",
    invalid_quantity: "Enter a quantity with up to three decimal places.",
    must_be_positive: "Enter a value greater than zero.",
    must_not_be_negative: "Enter zero or a positive amount.",
    line_total_mismatch: "The line total must match quantity × unit price, rounded to paise.",
    field_not_allowed: "This field cannot be changed here.",
  };
  return labels[field] ?? "Please check this value.";
}

function ErrorText({ value }: { value?: string }) {
  return value ? <span className="mt-1 block text-xs text-red-700">{fieldLabel(value)}</span> : null;
}

function inputClass(invalid: boolean) {
  return `w-full rounded-xl border bg-white px-3 py-2.5 text-sm outline-none transition focus:border-[var(--green)] ${invalid ? "border-red-400" : "border-[var(--line)]"}`;
}

export function POForm({ mode, id, expectedUpdatedAt, initialValues }: POFormProps) {
  const router = useRouter();
  const [values, setValues] = useState<POFormValues>(() => initialValues ?? emptyValues);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);

  const financial = useMemo(() => validateFinancials({
    lines: values.items.map(({ quantity, unit_price, line_total }) => ({ quantity, unitPrice: unit_price, lineTotal: line_total })),
    documentTotal: values.document_total,
    tolerance: null,
  }), [values.items, values.document_total]);

  const calculatedLines = useMemo(() => values.items.map((line) => {
    try {
      return formatINR(calculateLineTotalPaise(parseQuantityToThousandths(line.quantity), parseMoneyToPaise(line.unit_price)));
    } catch {
      return "—";
    }
  }), [values.items]);
  const lineArithmeticDiffers = useMemo(() => values.items.map((line) => {
    try {
      return calculateLineTotalPaise(parseQuantityToThousandths(line.quantity), parseMoneyToPaise(line.unit_price))
        !== parseMoneyToPaise(line.line_total);
    } catch {
      return false;
    }
  }), [values.items]);

  const calculatedSum = useMemo(() => {
    if (financial.sumLineTotalsPaise === null) return null;
    return formatINR(financial.sumLineTotalsPaise);
  }, [financial.sumLineTotalsPaise]);
  const printedTotal = useMemo(() => {
    try { return formatINR(parseMoneyToPaise(values.document_total)); } catch { return "—"; }
  }, [values.document_total]);

  function setHeader(field: keyof Omit<POFormValues, "items">, value: string) {
    setValues((current) => ({ ...current, [field]: value }));
    setErrors((current) => {
      const next = { ...current };
      delete next[field];
      return next;
    });
  }

  function setLine(index: number, field: keyof POFormLine, value: string) {
    setValues((current) => ({ ...current, items: current.items.map((line, lineIndex) => lineIndex === index ? { ...line, [field]: value } : line) }));
    setErrors((current) => {
      const next = { ...current };
      delete next[`items.${index}.${field}`];
      return next;
    });
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setErrors({});
    setMessage("");
    try {
      const response = await fetch(mode === "create" ? "/api/pos" : `/api/pos/${id}`, {
        method: mode === "create" ? "POST" : "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...values,
          ...(mode === "edit" ? { expected_updated_at: expectedUpdatedAt } : {}),
        }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) {
        if (body?.fieldErrors && typeof body.fieldErrors === "object") setErrors(body.fieldErrors);
        setMessage(body?.error ?? "The PO could not be saved. Please try again.");
        return;
      }
      const poId = body?.purchaseOrder?.id;
      if (typeof poId !== "string") {
        setMessage("The PO was saved, but the response could not be read. Refresh the dashboard.");
        return;
      }
      router.push(`/pos/${poId}`);
      router.refresh();
    } catch {
      setMessage("The PO could not be saved. Check your connection and try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-8">
      <section className="rounded-2xl border border-[var(--line)] bg-white p-5 sm:p-7">
        <h2 className="text-lg font-semibold">PO details</h2>
        <div className="mt-5 grid gap-5 sm:grid-cols-2">
          <label className="text-sm font-medium">PO number
            <input required value={values.po_number} onChange={(e) => setHeader("po_number", e.target.value)} className={`mt-2 ${inputClass(Boolean(errors.po_number))}`} aria-invalid={Boolean(errors.po_number)} />
            <ErrorText value={errors.po_number} />
          </label>
          <label className="text-sm font-medium">PO date
            <input required type="date" value={values.po_date} onChange={(e) => setHeader("po_date", e.target.value)} className={`mt-2 ${inputClass(Boolean(errors.po_date))}`} aria-invalid={Boolean(errors.po_date)} />
            <ErrorText value={errors.po_date} />
          </label>
          <label className="text-sm font-medium">Vendor name
            <input required value={values.vendor_name} onChange={(e) => setHeader("vendor_name", e.target.value)} className={`mt-2 ${inputClass(Boolean(errors.vendor_name))}`} aria-invalid={Boolean(errors.vendor_name)} />
            <ErrorText value={errors.vendor_name} />
          </label>
          <label className="text-sm font-medium">Printed document total (₹)
            <input required inputMode="decimal" value={values.document_total} onChange={(e) => setHeader("document_total", e.target.value)} className={`mt-2 ${inputClass(Boolean(errors.document_total))}`} aria-invalid={Boolean(errors.document_total)} />
            <ErrorText value={errors.document_total} />
          </label>
        </div>
      </section>

      <section className="rounded-2xl border border-[var(--line)] bg-white p-5 sm:p-7">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div><h2 className="text-lg font-semibold">Line items</h2><p className="mt-1 text-sm text-[var(--muted)]">Use the values printed on the purchase order.</p></div>
          <button type="button" onClick={() => setValues((current) => ({ ...current, items: [...current.items, blankLine()] }))} className="rounded-xl border border-[var(--line)] px-4 py-2.5 text-sm font-semibold hover:border-[var(--green)]">Add line item</button>
        </div>

        {values.items.length === 0 ? (
          <p className="mt-5 rounded-xl bg-[#f5f7f1] p-4 text-sm text-[var(--muted)]">Line items not checked</p>
        ) : (
          <div className="mt-5 space-y-4">
            {values.items.map((line, index) => (
              <fieldset key={index} className="rounded-xl border border-[var(--line)] p-4">
                <legend className="px-2 text-sm font-semibold">Line {index + 1}</legend>
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
                  {([
                    ["sku", "SKU"], ["description", "Description"], ["quantity", "Quantity"], ["unit_price", "Unit price (₹)"], ["line_total", "Printed line total (₹)"],
                  ] as const).map(([field, label]) => {
                    const error = errors[`items.${index}.${field}`];
                    return <label key={field} className="text-sm font-medium">{label}
                      <input required inputMode={field === "description" || field === "sku" ? "text" : "decimal"} value={line[field]} onChange={(e) => setLine(index, field, e.target.value)} className={`mt-2 ${inputClass(Boolean(error))}`} aria-invalid={Boolean(error)} />
                      <ErrorText value={error} />
                      {field === "unit_price" && <><span className="mt-1 block text-xs text-[var(--muted)]">Calculated: {calculatedLines[index]}</span>{lineArithmeticDiffers[index] && <span className="mt-1 block text-xs text-amber-800">Calculated amount differs from the printed line total.</span>}</>}
                    </label>;
                  })}
                </div>
                <button type="button" onClick={() => setValues((current) => ({ ...current, items: current.items.filter((_, lineIndex) => lineIndex !== index) }))} className="mt-4 text-sm font-medium text-red-700 hover:underline">Remove line</button>
              </fieldset>
            ))}
          </div>
        )}

        <div className="mt-5 grid gap-3 rounded-xl bg-[#f5f7f1] p-4 text-sm sm:grid-cols-2">
          <p>Calculated sum of printed line totals: <strong>{calculatedSum ?? (values.items.length ? "—" : "Not checked")}</strong></p>
          <p>Printed document total: <strong>{printedTotal}</strong></p>
          {financial.documentDifferencePaise !== null && financial.documentDifferencePaise !== BigInt(0) && <p className="sm:col-span-2 text-amber-800">The document total and line sum differ by {formatINR(financial.documentDifferencePaise < BigInt(0) ? -financial.documentDifferencePaise : financial.documentDifferencePaise)}. This draft can still be saved for correction.</p>}
        </div>
      </section>

      {message && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">{message}</p>}
      {errors.form && <p role="alert" className="text-sm text-red-700">{fieldLabel(errors.form)}</p>}
      <div className="flex flex-col-reverse justify-between gap-3 sm:flex-row">
        <button type="button" onClick={() => router.push("/dashboard")} className="rounded-xl border border-[var(--line)] px-5 py-3 text-sm font-semibold">Cancel</button>
        <button disabled={saving} type="submit" className="rounded-xl bg-[var(--green)] px-6 py-3 text-sm font-semibold text-white hover:bg-[var(--green-dark)] disabled:cursor-wait disabled:opacity-60">{saving ? "Saving…" : mode === "create" ? "Save draft" : "Save changes"}</button>
      </div>
    </form>
  );
}
