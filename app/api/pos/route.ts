import { requireAnyRole } from "@/lib/auth/require-role";
import { internalErrorResponse, logAuthorizationError } from "@/lib/auth/require-user";
import { validatePOInput } from "@/lib/po/request-validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const PO_COLUMNS =
  "id, creator_id, po_number, normalized_po_number, po_date, vendor_name, document_total, status, created_at, updated_at";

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

function databaseCode(error: unknown): string | undefined {
  if (!error || typeof error !== "object" || !("code" in error)) return undefined;
  return typeof error.code === "string" ? error.code : undefined;
}

export async function POST(request: Request): Promise<Response> {
  const auth = await requireAnyRole(["CREATOR"]);
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid request", fieldErrors: { form: "invalid_json" } }, { status: 400 });
  }
  const validation = validatePOInput(body);
  if (!validation.ok) {
    return Response.json({ error: "Please correct the highlighted fields", fieldErrors: validation.fieldErrors }, { status: 422 });
  }
  if (body && typeof body === "object" && "expected_updated_at" in body) {
    return Response.json({ error: "Please correct the highlighted fields", fieldErrors: { expected_updated_at: "field_not_allowed" } }, { status: 422 });
  }

  try {
    const { data, error } = await auth.context.supabase.rpc("save_purchase_order_draft", {
      p_id: null,
      p_expected_updated_at: null,
      p_po_number: validation.value.po_number,
      p_po_date: validation.value.po_date,
      p_vendor_name: validation.value.vendor_name,
      p_document_total: validation.documentTotalDecimal,
      p_items: validation.value.items,
    });
    if (error) {
      if (databaseCode(error) === "23505") {
        return Response.json({ error: "A PO with this number already exists" }, { status: 409, headers: { "Cache-Control": "no-store" } });
      }
      logAuthorizationError("purchase_order_create_rpc_failed", error);
      return internalErrorResponse();
    }
    return Response.json(data, { status: 201, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    logAuthorizationError("purchase_order_create_failed", error);
    return internalErrorResponse();
  }
}
