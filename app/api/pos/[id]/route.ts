import { requireAnyRole } from "@/lib/auth/require-role";
import { internalErrorResponse, logAuthorizationError } from "@/lib/auth/require-user";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PO_COLUMNS =
  "id, creator_id, po_number, normalized_po_number, status, created_at, updated_at";

type PurchaseOrderRouteProps = {
  params: Promise<{ id: string }>;
};

export async function GET(
  _request: Request,
  { params }: PurchaseOrderRouteProps,
): Promise<Response> {
  const auth = await requireAnyRole(["CREATOR", "APPROVER"]);
  if (!auth.ok) return auth.response;

  const { id } = await params;
  if (!UUID_PATTERN.test(id)) {
    return Response.json(
      { error: "Not found" },
      { status: 404, headers: { "Cache-Control": "no-store" } },
    );
  }

  try {
    const { data, error } = await auth.context.supabase
      .from("purchase_orders")
      .select(PO_COLUMNS)
      .eq("id", id)
      .maybeSingle();

    if (error) {
      logAuthorizationError("purchase_order_read_failed", error);
      return internalErrorResponse();
    }

    if (!data) {
      return Response.json(
        { error: "Not found" },
        { status: 404, headers: { "Cache-Control": "no-store" } },
      );
    }

    return Response.json(
      { purchaseOrder: data },
      { status: 200, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    logAuthorizationError("purchase_order_read_failed", error);
    return internalErrorResponse();
  }
}
