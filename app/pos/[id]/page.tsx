import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { POForm, type POFormValues } from "@/components/po/po-form";
import { displayINR, displayPODate } from "@/lib/po/presentation";
import { ReviewPOActions, SubmitPOButton } from "@/components/po/workflow-actions";

type PageProps = { params: Promise<{ id: string }> };
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function PurchaseOrderPage({ params }: PageProps) {
  const { id } = await params;
  if (!UUID_PATTERN.test(id)) notFound();
  const supabase = await createClient();
  const { data: claimsData, error: claimsError } = await supabase.auth.getClaims();
  const claims = claimsData?.claims;
  if (claimsError || !claims || typeof claims.sub !== "string") redirect("/login");

  const [{ data: roleRows, error: roleError }, { data: po, error: poError }] = await Promise.all([
    supabase.from("user_roles").select("role").eq("user_id", claims.sub),
    supabase.from("purchase_orders").select("id, creator_id, po_number, po_date, vendor_name, document_total, status, created_at, updated_at").eq("id", id).maybeSingle(),
  ]);
  if (roleError || poError) return <main className="mx-auto max-w-4xl px-6 py-12"><p role="alert" className="rounded-xl bg-red-50 p-4 text-sm text-red-800">The purchase order could not be loaded.</p></main>;
  const roles = (roleRows ?? []).map((row) => row.role).filter((role) => role === "CREATOR" || role === "APPROVER");
  if (!roles.length) redirect("/dashboard");
  if (!po) notFound();

  const [{ data: lines, error: lineError }, { data: history, error: historyError }] = await Promise.all([
    supabase.from("purchase_order_items")
    .select("sku, description, quantity, unit_price, line_total, line_number")
    .eq("purchase_order_id", id).order("line_number", { ascending: true }),
    supabase.from("purchase_order_status_history").select("id,previous_status,new_status,actor_id,created_at,comment").eq("purchase_order_id", id).order("created_at", { ascending: true }),
  ]);
  if (lineError || historyError) return <main className="mx-auto max-w-4xl px-6 py-12"><p role="alert" className="rounded-xl bg-red-50 p-4 text-sm text-red-800">The purchase order details could not be loaded.</p></main>;

  const editable = po.creator_id === claims.sub && roles.includes("CREATOR") && (po.status === "DRAFT" || po.status === "REJECTED");
  const canSubmit = editable;
  const canReview = roles.includes("APPROVER") && po.creator_id !== claims.sub && po.status === "SUBMITTED";
  const initialValues: POFormValues = {
    po_number: po.po_number,
    po_date: po.po_date ?? "",
    vendor_name: po.vendor_name ?? "",
    document_total: po.document_total === null ? "" : String(po.document_total),
    items: (lines ?? []).map((line) => ({
      sku: line.sku,
      description: line.description,
      quantity: String(line.quantity),
      unit_price: String(line.unit_price),
      line_total: String(line.line_total),
    })),
  };

  return <main className="min-h-screen px-5 py-8 sm:px-8 sm:py-12">
    <div className="mx-auto max-w-5xl">
      <Link href="/dashboard" className="text-sm font-medium text-[var(--green)] hover:underline">← Dashboard</Link>
      <p className="mt-7 text-xs font-semibold uppercase tracking-[0.16em] text-[var(--muted)]">{po.status} purchase order</p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight">{editable ? "Edit purchase order" : po.po_number}</h1>
      {!editable && <div className="mt-6 rounded-2xl border border-[var(--line)] bg-white p-6">
        <dl className="grid gap-5 sm:grid-cols-2">
          <div><dt className="text-xs uppercase tracking-wide text-[var(--muted)]">PO number</dt><dd className="mt-1 font-medium">{po.po_number}</dd></div>
          <div><dt className="text-xs uppercase tracking-wide text-[var(--muted)]">Vendor</dt><dd className="mt-1 font-medium">{po.vendor_name ?? "—"}</dd></div>
          <div><dt className="text-xs uppercase tracking-wide text-[var(--muted)]">PO date</dt><dd className="mt-1 font-medium">{displayPODate(po.po_date)}</dd></div>
          <div><dt className="text-xs uppercase tracking-wide text-[var(--muted)]">Document total</dt><dd className="mt-1 font-medium">{displayINR(po.document_total)}</dd></div>
        </dl>
        <h2 className="mt-7 font-semibold">Line items</h2>
        {(lines ?? []).length === 0 ? <p className="mt-3 text-sm text-[var(--muted)]">Line items not checked</p> : <ul className="mt-3 divide-y divide-[var(--line)]">{lines!.map((line) => <li key={line.line_number} className="grid gap-2 py-3 text-sm sm:grid-cols-[1fr_2fr_1fr_1fr_1fr]"><span>{line.sku}</span><span>{line.description}</span><span>Qty {String(line.quantity)}</span><span>Unit {displayINR(line.unit_price)}</span><span>Total {displayINR(line.line_total)}</span></li>)}</ul>}
        {(po.status === "SUBMITTED" || po.status === "APPROVED") && <p className="mt-5 text-sm text-[var(--muted)]">This PO is locked for editing.</p>}
      </div>}
      {editable && <div className="mt-8"><POForm mode="edit" id={id} expectedUpdatedAt={po.updated_at} initialValues={initialValues} /></div>}
      {canSubmit && <SubmitPOButton id={id} header={{ po_number: po.po_number, po_date: po.po_date ?? "", vendor_name: po.vendor_name ?? "", document_total: po.document_total === null ? "" : String(po.document_total) }} lines={initialValues.items} />}
      {canReview && <ReviewPOActions id={id} />}
      {!!history?.length && <section className="mt-8 rounded-2xl border border-[var(--line)] bg-white p-6"><h2 className="font-semibold">Status history</h2><ol className="mt-4 space-y-4">{history.map((entry) => <li key={entry.id} className="border-l-2 border-[var(--green)] pl-4 text-sm"><p className="font-medium">{entry.previous_status} → {entry.new_status}</p><p className="mt-1 text-[var(--muted)]">Actor {entry.actor_id} · {new Date(entry.created_at).toLocaleString()}</p>{entry.comment && <p className="mt-1">{entry.comment}</p>}</li>)}</ol></section>}
    </div>
  </main>;
}
