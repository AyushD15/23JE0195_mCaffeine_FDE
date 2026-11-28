import { requireAnyRole } from "@/lib/auth/require-role";
import { internalErrorResponse, logAuthorizationError } from "@/lib/auth/require-user";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function record(value: unknown): value is Record<string, unknown> { return typeof value === "object" && value !== null && !Array.isArray(value); }

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAnyRole(["APPROVER"]);
  if (!auth.ok) return auth.response;
  const { id } = await params;
  if (!UUID.test(id)) return Response.json({ error: "Not found" }, { status: 404 });
  let body: unknown;
  try { body = await request.json(); } catch { return Response.json({ error: "Invalid request" }, { status: 400 }); }
  if (!record(body) || (body.action !== "APPROVE" && body.action !== "REJECT") ||
      Object.keys(body).some((key) => !["action", "comment"].includes(key)) ||
      (body.comment !== undefined && body.comment !== null && typeof body.comment !== "string")) {
    return Response.json({ error: "Invalid review request" }, { status: 400 });
  }
  const comment = typeof body.comment === "string" ? body.comment.trim() : null;
  if (body.action === "REJECT" && !comment) return Response.json({ error: "A rejection reason is required", fieldErrors: { comment: "required" } }, { status: 422 });
  try {
    const { data: po, error: readError } = await auth.context.supabase.from("purchase_orders")
      .select("id,creator_id,status").eq("id", id).maybeSingle();
    if (readError) throw readError;
    if (!po) return Response.json({ error: "Not found" }, { status: 404 });
    if (po.creator_id === auth.context.user.id) return Response.json({ error: "Self review is not permitted" }, { status: 403 });
    if (po.status !== "SUBMITTED") return Response.json({ error: "Only submitted POs can be reviewed" }, { status: 409 });
    const { data, error } = await auth.context.supabase.rpc("review_purchase_order", { p_id: id, p_action: body.action, p_comment: comment });
    if (error) {
      if (error.code === "42501") return Response.json({ error: "Self review is not permitted" }, { status: 403 });
      logAuthorizationError("purchase_order_review_failed", error);
      return internalErrorResponse();
    }
    const result = data as { outcome?: string } | null;
    // The RLS-protected lookup above found a submitted PO, so a missing RPC
    // outcome now means another reviewer won the race.
    if (result?.outcome === "not_found") return Response.json({ error: "This PO was already reviewed" }, { status: 409 });
    if (result?.outcome === "locked") return Response.json({ error: "This PO was already reviewed" }, { status: 409 });
    return Response.json(data, { status: 200, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    logAuthorizationError("purchase_order_review_failed", error);
    return internalErrorResponse();
  }
}
