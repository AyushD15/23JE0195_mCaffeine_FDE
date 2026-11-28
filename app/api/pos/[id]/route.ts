import { requireAnyRole } from "@/lib/auth/require-role";
import { internalErrorResponse, logAuthorizationError } from "@/lib/auth/require-user";
import { validatePOInput } from "@/lib/po/request-validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PO_COLUMNS =
  "id, creator_id, po_number, normalized_po_number, po_date, vendor_name, document_total, status, created_at, updated_at";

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

    const { data: lineItems, error: lineError } = await auth.context.supabase
      .from("purchase_order_items")
      .select("id, purchase_order_id, line_number, sku, description, quantity, unit_price, line_total, created_at, updated_at")
      .eq("purchase_order_id", id)
      .order("line_number", { ascending: true });
    if (lineError) {
      logAuthorizationError("purchase_order_items_read_failed", lineError);
      return internalErrorResponse();
    }

    return Response.json(
      { purchaseOrder: data, lineItems: lineItems ?? [] },
      { status: 200, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    logAuthorizationError("purchase_order_read_failed", error);
    return internalErrorResponse();
  }
}

function databaseCode(error: unknown): string | undefined {
  if (!error || typeof error !== "object" || !("code" in error)) return undefined;
  return typeof error.code === "string" ? error.code : undefined;
}

function conflict(message: string): Response {
  return Response.json({ error: message }, { status: 409, headers: { "Cache-Control": "no-store" } });
}

export async function PATCH(
  request: Request,
  { params }: PurchaseOrderRouteProps,
): Promise<Response> {
  const auth = await requireAnyRole(["CREATOR"]);
  if (!auth.ok) return auth.response;

  const { id } = await params;
  if (!UUID_PATTERN.test(id)) {
    return Response.json({ error: "Not found" }, { status: 404, headers: { "Cache-Control": "no-store" } });
  }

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
  const expectedUpdatedAt =
    body && typeof body === "object" && "expected_updated_at" in body
      ? body.expected_updated_at
      : null;
  if (typeof expectedUpdatedAt !== "string" || !Number.isFinite(Date.parse(expectedUpdatedAt))) {
    return Response.json({ error: "Please reload this PO before saving", fieldErrors: { expected_updated_at: "required_valid_timestamp" } }, { status: 422 });
  }

  try {
    const { data: existing, error: readError } = await auth.context.supabase
      .from("purchase_orders")
      .select("id, creator_id, status")
      .eq("id", id)
      .maybeSingle();
    if (readError) {
      logAuthorizationError("purchase_order_edit_lookup_failed", readError);
      return internalErrorResponse();
    }
    if (!existing) {
      return Response.json({ error: "Not found" }, { status: 404, headers: { "Cache-Control": "no-store" } });
    }
    if (existing.creator_id !== auth.context.user.id) {
      return Response.json({ error: "Not found" }, { status: 404, headers: { "Cache-Control": "no-store" } });
    }
    if (existing.status !== "DRAFT" && existing.status !== "REJECTED") {
      return conflict("This PO can no longer be edited");
    }

    const { data, error } = await auth.context.supabase.rpc("update_purchase_order_with_items", {
      p_id: id,
      p_expected_updated_at: expectedUpdatedAt,
      p_po_number: validation.value.po_number,
      p_po_date: validation.value.po_date,
      p_vendor_name: validation.value.vendor_name,
      p_document_total: validation.documentTotalDecimal,
      p_items: validation.value.items,
    });
    if (error) {
      if (databaseCode(error) === "23505") {
        return conflict("A PO with this number already exists");
      }
      logAuthorizationError("purchase_order_edit_failed", error);
      return internalErrorResponse();
    }

    const result = data as { outcome?: string } | null;
    if (result?.outcome === "not_found") {
      return Response.json({ error: "Not found" }, { status: 404, headers: { "Cache-Control": "no-store" } });
    }
    if (result?.outcome === "locked") return conflict("This PO can no longer be edited");
    if (result?.outcome === "conflict") return conflict("This PO changed since you opened it. Reload and try again.");
    if (result?.outcome !== "updated") {
      logAuthorizationError("purchase_order_edit_unexpected_result", new Error("Unexpected RPC outcome"));
      return internalErrorResponse();
    }
    return Response.json(data, { status: 200, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    logAuthorizationError("purchase_order_edit_failed", error);
    return internalErrorResponse();
  }
}
