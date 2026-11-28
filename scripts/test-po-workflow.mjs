import { randomUUID } from "node:crypto";
import { createServerClient } from "@supabase/ssr";

const accounts = [
  ["creator1", "creator1@example.com", "TEST_CREATOR1_PASSWORD"],
  ["creator2", "creator2@example.com", "TEST_CREATOR2_PASSWORD"],
  ["approver1", "approver1@example.com", "TEST_APPROVER1_PASSWORD"],
  ["lead1", "lead1@example.com", "TEST_LEAD1_PASSWORD"],
];
const required = ["NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "PO_TEST_APP_URL", ...accounts.map(([, , key]) => key)];
const missing = required.filter((name) => !process.env[name]?.trim());
if (missing.length) { console.log(`NOT RUN. Missing process environment variable(s): ${missing.join(", ")}.`); process.exit(2); }

const base = new URL(process.env.PO_TEST_APP_URL);
const runId = randomUUID().replaceAll("-", "").toUpperCase();
const users = new Map();
const records = [];
let passed = 0; let failed = 0;
function assert(ok, code = "ASSERTION_FAILED") { if (!ok) { const error = new Error("Workflow assertion failed"); error.code = code; throw error; } }
function jarAdapter() {
  const jar = new Map();
  return { jar, cookies: { getAll: () => [...jar].map(([name, value]) => ({ name, value })), setAll: (list) => list.forEach(({ name, value, options }) => options?.maxAge === 0 ? jar.delete(name) : jar.set(name, value)) }, header: () => [...jar].map(([k, v]) => `${k}=${v}`).join("; ") };
}
async function login([key, email, passwordName]) {
  const adapter = jarAdapter();
  const supabase = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, { cookies: adapter.cookies });
  const { data, error } = await supabase.auth.signInWithPassword({ email, password: process.env[passwordName] });
  if (error) throw error;
  users.set(key, { adapter, supabase, id: data.user.id, email });
}
async function request(user, path, method = "POST", body) {
  const response = await fetch(new URL(path, base), { method, headers: { ...(user ? { Cookie: user.adapter.header() } : {}), ...(body ? { "Content-Type": "application/json" } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });
  for (const header of response.headers.getSetCookie?.() ?? []) { const pair = header.split(";", 1)[0]; const i = pair.indexOf("="); if (i > 0) user?.adapter.jar.set(pair.slice(0, i), pair.slice(i + 1)); }
  let data = null; try { data = await response.json(); } catch { /* status is enough */ }
  return { status: response.status, data };
}
async function test(label, work) { try { await work(); passed++; console.log(`PASSED ${label}`); } catch (error) { failed++; console.log(`FAILED ${label} (${/^[A-Z0-9_-]+$/i.test(error?.code ?? "") ? error.code : "ASSERTION_FAILED"})`); } }
function draftPayload(suffix) { return { po_number: `TEST-5-${runId}-${suffix}`, po_date: "2026-11-28", vendor_name: "Workflow test vendor", document_total: "100.00", items: [{ sku: "TEST-SKU", description: "Workflow test item", quantity: "1.000", unit_price: "100.00", line_total: "100.00" }] }; }
async function create(key, suffix, overrides = {}) {
  const result = await request(users.get(key), "/api/pos", "POST", { ...draftPayload(suffix), ...overrides });
  assert(result.status === 201, `CREATE_${result.status}`);
  const po = result.data.purchaseOrder;
  records.push({ id: po.id, po_number: po.po_number, creator_id: po.creator_id, email: users.get(key).email });
  return po.id;
}

try {
  for (const account of accounts) await login(account);
  await test("unauthenticated submit returns 401", async () => assert((await request(null, `/api/pos/${"00000000-0000-4000-8000-000000000000"}/submit`)).status === 401));
  await test("unauthenticated review returns 401", async () => assert((await request(null, `/api/pos/${"00000000-0000-4000-8000-000000000000"}/review`, "POST", { action: "APPROVE" })).status === 401));
  const own = await create("creator1", "CREATOR1");
  const moveTarget = await create("creator1", "MOVE-TARGET");
  const other = await create("creator2", "CREATOR2");
  await test("Creator cannot move a line item to another PO", async () => {
    const { data: items, error: readError } = await users.get("creator1").supabase
      .from("purchase_order_items").select("id,purchase_order_id").eq("purchase_order_id", own);
    if (readError) throw readError;
    assert(items?.length === 1, "TEST_LINE_ITEM_NOT_FOUND");
    const { error } = await users.get("creator1").supabase.from("purchase_order_items")
      .update({ purchase_order_id: moveTarget }).eq("id", items[0].id).select("id");
    assert(error?.code === "42501", "LINE_ITEM_MOVE_NOT_FORBIDDEN");
    const { data: unchanged, error: verifyError } = await users.get("creator1").supabase
      .from("purchase_order_items").select("purchase_order_id").eq("id", items[0].id).single();
    if (verifyError) throw verifyError;
    assert(unchanged.purchase_order_id === own, "LINE_ITEM_PARENT_CHANGED");
  });
  await test("incomplete zero-line draft saves but submission does not pass silently", async () => {
    const po = await create("creator1", "EMPTY", { po_date: "", vendor_name: "", document_total: "", items: [] });
    const result = await request(users.get("creator1"), `/api/pos/${po}/submit`);
    assert(result.status === 422 && result.data.fieldErrors?.items === "Line items not checked");
  });
  await test("inclusive one rupee mismatch saves and submits", async () => {
    const po = await create("creator1", "ONE-RUPEE", { document_total: "101.00" });
    assert((await request(users.get("creator1"), `/api/pos/${po}/submit`)).status === 200);
  });
  await test("greater-than-one-rupee mismatch stays draft and is blocked at submission", async () => {
    const po = await create("creator2", "OVER-TOLERANCE", { document_total: "101.01" });
    const result = await request(users.get("creator2"), `/api/pos/${po}/submit`);
    assert(result.status === 422);
  });
  await test("Creator cannot submit another creator's PO", async () => assert((await request(users.get("creator1"), `/api/pos/${other}/submit`)).status === 404));
  await test("Approver cannot review a DRAFT PO hidden by RLS", async () => assert((await request(users.get("approver1"), `/api/pos/${other}/review`, "POST", { action: "APPROVE" })).status === 404));
  await test("Approver cannot create a PO", async () => assert((await request(users.get("approver1"), "/api/pos", "POST", draftPayload("APPROVER-CREATE"))).status === 403));
  await test("Approver cannot edit PO contents", async () => assert((await request(users.get("approver1"), `/api/pos/${own}`, "PATCH", { ...draftPayload("APPROVER-EDIT"), expected_updated_at: new Date().toISOString() })).status === 403));
  await test("direct creator status update is denied", async () => {
    const { error } = await users.get("creator1").supabase.from("purchase_orders").update({ status: "APPROVED" }).eq("id", own).select("id");
    assert(Boolean(error), "STATUS_COLUMN_WRITE_ACCEPTED");
  });
  await test("Approver cannot submit", async () => assert((await request(users.get("approver1"), `/api/pos/${own}/submit`)).status === 403));
  await test("Creator can submit own draft", async () => assert((await request(users.get("creator1"), `/api/pos/${own}/submit`)).status === 200));
  await test("Creator cannot edit submitted PO", async () => assert((await request(users.get("creator1"), `/api/pos/${own}`, "PATCH", { ...draftPayload("EDIT-SUBMITTED"), expected_updated_at: new Date().toISOString() })).status === 409));
  await test("Creator cannot modify submitted PO line items", async () => {
    const { data: items, error } = await users.get("creator1").supabase.from("purchase_order_items").select("id").eq("purchase_order_id", own);
    if (error) throw error;
    assert(items?.length === 1, "TEST_LINE_ITEM_NOT_FOUND");
    const result = await users.get("creator1").supabase.from("purchase_order_items").update({ description: "forbidden edit" }).eq("id", items[0].id).select("id");
    assert(Boolean(result.error) || result.data?.length === 0, "SUBMITTED_LINE_EDIT_ACCEPTED");
  });
  await test("Creator cannot review", async () => assert((await request(users.get("creator2"), `/api/pos/${own}/review`, "POST", { action: "APPROVE" })).status === 403));
  await test("creator1 cannot approve their own PO", async () => assert((await request(users.get("creator1"), `/api/pos/${own}/review`, "POST", { action: "APPROVE" })).status === 403));
  await test("dual-role Creator cannot review own submitted PO", async () => {
    const leadPO = await create("lead1", "LEAD1-SELF");
    assert((await request(users.get("lead1"), `/api/pos/${leadPO}/submit`)).status === 200);
    assert((await request(users.get("lead1"), `/api/pos/${leadPO}/review`, "POST", { action: "APPROVE" })).status === 403);
  });
  await test("Approver rejects submitted PO only with reason", async () => {
    const po = await create("creator2", "REJECT");
    assert((await request(users.get("creator2"), `/api/pos/${po}/submit`)).status === 200);
    assert((await request(users.get("approver1"), `/api/pos/${po}/review`, "POST", { action: "REJECT" })).status === 422);
    const result = await request(users.get("approver1"), `/api/pos/${po}/review`, "POST", { action: "REJECT", comment: "TEST-5 rejection reason" });
    assert(result.status === 200 && result.data.history?.new_status === "REJECTED");
    const editable = await request(users.get("creator2"), `/api/pos/${po}`, "GET");
    assert(editable.status === 200);
    const patched = await request(users.get("creator2"), `/api/pos/${po}`, "PATCH", { ...draftPayload("REJECT-EDITED"), expected_updated_at: editable.data.purchaseOrder.updated_at });
    assert(patched.status === 200);
    assert((await request(users.get("creator2"), `/api/pos/${po}/submit`)).status === 200);
  });
  await test("Approver approves submitted PO and RPC returns audit decision", async () => {
    const po = await create("creator1", "APPROVE");
    assert((await request(users.get("creator1"), `/api/pos/${po}/submit`)).status === 200);
    const result = await request(users.get("approver1"), `/api/pos/${po}/review`, "POST", { action: "APPROVE", comment: "TEST-5 approved" });
    assert(result.status === 200 && result.data.history?.new_status === "APPROVED" && result.data.decision === "APPROVE");
  });
  await test("lead1 can review another creator's submitted PO", async () => {
    const po = await create("creator2", "LEAD-REVIEW");
    assert((await request(users.get("creator2"), `/api/pos/${po}/submit`)).status === 200);
    const result = await request(users.get("lead1"), `/api/pos/${po}/review`, "POST", { action: "APPROVE" });
    assert(result.status === 200 && result.data.history?.new_status === "APPROVED");
  });
  await test("concurrent reviews yield exactly one decision", async () => {
    const po = await create("creator1", "CONCURRENT");
    assert((await request(users.get("creator1"), `/api/pos/${po}/submit`)).status === 200);
    const results = await Promise.all([
      request(users.get("approver1"), `/api/pos/${po}/review`, "POST", { action: "APPROVE" }),
      request(users.get("lead1"), `/api/pos/${po}/review`, "POST", { action: "REJECT", comment: "TEST-5 concurrent rejection" }),
    ]);
    assert(results.filter((result) => result.status === 200).length === 1, "EXPECTED_ONE_REVIEW_WINNER");
    assert(results.filter((result) => result.status === 409).length === 1, "EXPECTED_ONE_REVIEW_CONFLICT");
  });
  await test("normal users cannot insert audit history directly", async () => {
    const { error } = await users.get("creator1").supabase.from("purchase_order_status_history").insert({
      purchase_order_id: own, previous_status: "DRAFT", new_status: "SUBMITTED", actor_id: users.get("creator1").id,
    });
    assert(Boolean(error), "DIRECT_AUDIT_INSERT_ACCEPTED");
    const update = await users.get("creator1").supabase.from("purchase_order_status_history").update({ comment: "forged" }).eq("purchase_order_id", own);
    assert(Boolean(update.error), "DIRECT_AUDIT_UPDATE_ACCEPTED");
    const remove = await users.get("creator1").supabase.from("purchase_order_status_history").delete().eq("purchase_order_id", own);
    assert(Boolean(remove.error), "DIRECT_AUDIT_DELETE_ACCEPTED");
  });
} finally {
  console.log(`\nWorkflow results: ${passed} passed, ${failed} failed.`);
  console.log("TEST DATA WAS NOT DELETED. Review and clean only these exact PO identifiers after verifying owner and number:");
  for (const record of records) console.log(`${record.id} | ${record.email} | ${record.po_number}`);
  for (const user of users.values()) await user.supabase.auth.signOut().catch(() => {});
}
if (failed) process.exitCode = 1;
