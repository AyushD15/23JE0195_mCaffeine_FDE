import { requireAnyRole } from "@/lib/auth/require-role";
import { internalErrorResponse, logAuthorizationError } from "@/lib/auth/require-user";
import { validatePOForSubmission } from "@/lib/po/submission-validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAnyRole(["CREATOR"]);
  if (!auth.ok) return auth.response;
  const { id } = await params;
  if (!UUID.test(id)) return Response.json({ error: "Not found" }, { status: 404 });
  try {
    const { data: po, error } = await auth.context.supabase.from("purchase_orders")
      .select("id,creator_id,po_number,po_date,vendor_name,document_total,status")
      .eq("id", id).maybeSingle();
    if (error) throw error;
    if (!po || po.creator_id !== auth.context.user.id) return Response.json({ error: "Not found" }, { status: 404 });
    if (po.status !== "DRAFT" && po.status !== "REJECTED") return Response.json({ error: "This PO cannot be submitted" }, { status: 409 });
    const { data: lines, error: linesError } = await auth.context.supabase.from("purchase_order_items")
      .select("sku,description,quantity,unit_price,line_total").eq("purchase_order_id", id).order("line_number");
    if (linesError) throw linesError;
    const validation = validatePOForSubmission(po, lines ?? []);
    if (!validation.ok) return Response.json({ error: "Please correct the PO before submitting", fieldErrors: validation.fieldErrors }, { status: 422, headers: { "Cache-Control": "no-store" } });
    const { data, error: rpcError } = await auth.context.supabase.rpc("submit_purchase_order", { p_id: id });
    if (rpcError) {
      if (rpcError.code === "23514") return Response.json({ error: rpcError.message.includes("tolerance") ? "Document total must match the line total within ₹1.00" : "The PO is incomplete or its line arithmetic is invalid" }, { status: 422 });
      if (rpcError.code === "P0002") return Response.json({ error: "Not found" }, { status: 404 });
      if (rpcError.code === "42501") return Response.json({ error: "Insufficient permissions" }, { status: 403 });
      logAuthorizationError("purchase_order_submit_failed", rpcError);
      return internalErrorResponse();
    }
    const result = data as { outcome?: string } | null;
    if (result?.outcome === "not_found") return Response.json({ error: "Not found" }, { status: 404 });
    if (result?.outcome === "locked") return Response.json({ error: "This PO cannot be submitted" }, { status: 409 });
    return Response.json(data, { status: 200, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    logAuthorizationError("purchase_order_submit_failed", error);
    return internalErrorResponse();
  }
}
