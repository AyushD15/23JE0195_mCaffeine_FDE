"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { validatePOForSubmission } from "@/lib/po/submission-validation";
import type { POFormLine } from "@/components/po/po-form";

function submissionError(code: string | undefined): string {
  if (code === "Line items not checked") return "Line items not checked";
  if (code === "document_total_mismatch") return "Printed document total must match the line total within ₹1.00.";
  if (code === "line_total_mismatch") return "Correct the line total arithmetic before submitting.";
  if (code === "required") return "Complete the required PO header fields before submitting.";
  return "Correct the PO values before submitting.";
}

export function SubmitPOButton({ id, header, lines }: { id: string; header: { po_number: string; po_date: string; vendor_name: string; document_total: string }; lines: POFormLine[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const validation = validatePOForSubmission(header, lines);
  async function submit() {
    if (!validation.ok) { setMessage(submissionError(Object.values(validation.fieldErrors)[0])); return; }
    setBusy(true); setMessage("");
    try {
      const response = await fetch(`/api/pos/${id}/submit`, { method: "POST" });
      const body = await response.json();
      if (!response.ok) { setMessage(body.error ?? "Submission failed."); return; }
      setMessage("Purchase order submitted."); router.refresh();
    } catch { setMessage("Submission failed. Please try again."); }
    finally { setBusy(false); }
  }
  return <div className="mt-5">{!validation.ok && <p className="mb-2 text-sm text-amber-800">{submissionError(Object.values(validation.fieldErrors)[0])}</p>}<button type="button" disabled={busy || !validation.ok} onClick={submit} className="rounded-xl bg-[var(--green)] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60">{busy ? "Submitting…" : "Submit for approval"}</button>{message && <p role="status" className="mt-2 text-sm">{message}</p>}</div>;
}

export function ReviewPOActions({ id }: { id: string }) {
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  async function review(action: "APPROVE" | "REJECT") {
    setBusy(true); setMessage("");
    try {
      const response = await fetch(`/api/pos/${id}/review`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action, ...(action === "REJECT" ? { comment: reason } : {}) }) });
      const body = await response.json();
      if (!response.ok) { setMessage(body.error ?? "Review failed."); return; }
      setMessage(action === "APPROVE" ? "Purchase order approved." : "Purchase order rejected.");
      // The Approver may lose RLS visibility immediately; show the RPC result directly.
    } catch { setMessage("Review failed. Please try again."); }
    finally { setBusy(false); }
  }
  return <section className="mt-6 rounded-2xl border border-[var(--line)] bg-white p-5">
    <h2 className="font-semibold">Review purchase order</h2>
    <label className="mt-4 block text-sm font-medium">Rejection reason
      <textarea value={reason} onChange={(event) => setReason(event.target.value)} className="mt-2 w-full rounded-xl border border-[var(--line)] p-3" rows={3} />
    </label>
    <div className="mt-4 flex flex-wrap gap-3">
      <button disabled={busy} onClick={() => review("APPROVE")} className="rounded-xl bg-[var(--green)] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60">Approve</button>
      <button disabled={busy || !reason.trim()} onClick={() => review("REJECT")} className="rounded-xl border border-red-300 px-4 py-2.5 text-sm font-semibold text-red-800 disabled:opacity-50">Reject</button>
    </div>
    {message && <p role="status" className="mt-3 text-sm">{message}</p>}
  </section>;
}
