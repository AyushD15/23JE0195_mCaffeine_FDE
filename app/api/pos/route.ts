import { requireAnyRole } from "@/lib/auth/require-role";
import { internalErrorResponse, logAuthorizationError } from "@/lib/auth/require-user";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const PO_COLUMNS =
  "id, creator_id, po_number, normalized_po_number, status, created_at, updated_at";

export async function GET(): Promise<Response> {
  const auth = await requireAnyRole(["CREATOR", "APPROVER"]);
  if (!auth.ok) return auth.response;

  try {
    const { data, error } = await auth.context.supabase
      .from("purchase_orders")
      .select(PO_COLUMNS)
      .order("created_at", { ascending: false });

    if (error) {
      logAuthorizationError("purchase_order_list_failed", error);
      return internalErrorResponse();
    }

    return Response.json(
      { purchaseOrders: data ?? [] },
      { status: 200, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    logAuthorizationError("purchase_order_list_failed", error);
    return internalErrorResponse();
  }
}
