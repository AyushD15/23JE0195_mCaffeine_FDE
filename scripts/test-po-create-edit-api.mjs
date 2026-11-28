import { randomUUID } from "node:crypto";
import { createServerClient } from "@supabase/ssr";

const accounts = [
  { key: "creator1", email: "creator1@example.com", password: "TEST_CREATOR1_PASSWORD" },
  { key: "creator2", email: "creator2@example.com", password: "TEST_CREATOR2_PASSWORD" },
  { key: "approver1", email: "approver1@example.com", password: "TEST_APPROVER1_PASSWORD" },
  { key: "lead1", email: "lead1@example.com", password: "TEST_LEAD1_PASSWORD" },
];
const required = ["NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "PO_TEST_APP_URL", ...accounts.map((account) => account.password)];
const missing = required.filter((name) => !process.env[name]?.trim());
if (missing.length) {
  console.log(`NOT RUN. Missing process environment variable(s): ${missing.join(", ")}.`);
  console.log("This script never reads .env.local and does not print credentials.");
  process.exit(2);
}

const baseURL = new URL(process.env.PO_TEST_APP_URL);
if (!/^https?:$/.test(baseURL.protocol)) throw new Error("PO_TEST_APP_URL must use HTTP or HTTPS");
const results = [];
const users = new Map();
const testPOs = [];
const runId = randomUUID().replaceAll("-", "").toUpperCase();

function assert(condition, code = "ASSERTION_FAILED") {
  if (!condition) {
    const error = new Error("Integration assertion failed");
    error.code = code;
    throw error;
  }
}

function safeCode(error) {
  return error && typeof error.code === "string" && /^[A-Z0-9_-]+$/i.test(error.code)
    ? error.code
    : "REQUEST_FAILED";
}

async function test(name, run) {
  try {
    const result = await run();
    results.push({ name, status: "PASSED" });
    console.log(`PASSED ${name}`);
    return result;
  } catch (error) {
    results.push({ name, status: "FAILED", code: safeCode(error) });
    console.log(`FAILED ${name} (${safeCode(error)})`);
    return null;
  }
}

function cookieAdapter() {
  const jar = new Map();
  return {
    jar,
    cookies: {
      getAll: () => [...jar].map(([name, value]) => ({ name, value })),
      setAll: (updates) => {
        for (const { name, value, options } of updates) {
          if (options?.maxAge === 0 || options?.expires?.getTime?.() <= Date.now()) jar.delete(name);
          else jar.set(name, value);
        }
      },
    },
    header: () => [...jar].map(([name, value]) => `${name}=${value}`).join("; "),
  };
}

async function signIn(account) {
  const adapter = cookieAdapter();
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    { cookies: adapter.cookies },
  );
  const { data, error } = await supabase.auth.signInWithPassword({
    email: account.email,
    password: process.env[account.password],
  });
  if (error) throw error;
  assert(Boolean(data.user?.id));
  return { supabase, adapter, userId: data.user.id, email: account.email };
}

async function api(actor, path, init = {}) {
  const response = await fetch(new URL(path, baseURL), {
    ...init,
    headers: {
      ...(actor?.adapter.header() ? { Cookie: actor.adapter.header() } : {}),
      ...(init.body ? { "Content-Type": "application/json" } : {}),
      ...init.headers,
    },
  });
  for (const header of response.headers.getSetCookie?.() ?? []) {
    const [pair, ...attributes] = header.split(";");
    const separator = pair.indexOf("=");
    if (separator < 1) continue;
    const name = pair.slice(0, separator);
    const value = pair.slice(separator + 1);
    if (attributes.some((attribute) => /^\s*max-age=0/i.test(attribute))) actor?.adapter.jar.delete(name);
    else actor?.adapter.jar.set(name, value);
  }
  let body = null;
  try { body = await response.json(); } catch { /* Keep response status only. */ }
  return { response, body };
}

function payload(poNumber, overrides = {}) {
  return {
    po_number: poNumber,
    po_date: "2026-11-28",
    vendor_name: "TEST-4C integration vendor",
    document_total: "1.00",
    items: [{ sku: "TEST-SKU", description: "TEST-4C item", quantity: "1.000", unit_price: "1.00", line_total: "1.00" }],
    ...overrides,
  };
}

function directRpcInput(poNumber, overrides = {}) {
  return {
    p_po_number: poNumber,
    p_po_date: "2026-11-28",
    p_vendor_name: "TEST-4C direct RPC",
    p_document_total: "1.00",
    p_items: [],
    ...overrides,
  };
}

async function assertRpcRejected(actor, poNumber, overrides, expectedCode) {
  const { data, error } = await actor.supabase.rpc("create_purchase_order_with_items", directRpcInput(poNumber, overrides));
  assert(Boolean(error), "INVALID_RPC_INPUT_ACCEPTED");
  if (expectedCode) assert(error.code === expectedCode, `UNEXPECTED_SQLSTATE_${error.code ?? "NONE"}`);
  assert(data === null);
}

async function assertDataApiInsertRejected(actor, table, values, expectedCode = "23514") {
  const { data, error } = await actor.supabase.from(table).insert(values).select("id").maybeSingle();
  assert(Boolean(error), "INVALID_DIRECT_TABLE_WRITE_ACCEPTED");
  assert(error.code === expectedCode, `UNEXPECTED_SQLSTATE_${error.code ?? "NONE"}`);
  assert(data === null);
}

async function assertDataApiUpdateRejected(actor, table, values, filters, expectedCode = "23514") {
  let query = actor.supabase.from(table).update(values);
  for (const [column, value] of Object.entries(filters)) query = query.eq(column, value);
  const { data, error } = await query.select("id").maybeSingle();
  assert(Boolean(error), "INVALID_DIRECT_TABLE_UPDATE_ACCEPTED");
  assert(error.code === expectedCode, `UNEXPECTED_SQLSTATE_${error.code ?? "NONE"}`);
  assert(data === null);
}

function remember(body) {
  const po = body?.purchaseOrder;
  if (po?.id && po.po_number && po.creator_id) {
    testPOs.push({ id: po.id, poNumber: po.po_number, ownerEmail: [...users.values()].find((user) => user.userId === po.creator_id)?.email ?? "VERIFY_OWNER" });
  }
  return body;
}

try {
  const anonymous = await test("unauthenticated POST returns 401", async () => {
    const result = await api(null, "/api/pos", { method: "POST", body: JSON.stringify(payload(`TEST-4C-${runId}-ANON`)) });
    assert(result.response.status === 401);
  });

  for (const account of accounts) {
    await test(`${account.key} can establish an authenticated session`, async () => {
      const actor = await signIn(account);
      users.set(account.key, actor);
    });
  }
  const creator1 = users.get("creator1");
  const creator2 = users.get("creator2");
  const approver = users.get("approver1");
  const lead = users.get("lead1");
  if (!creator1 || !creator2 || !approver || !lead) throw new Error("REQUIRED_SESSION_UNAVAILABLE");

  const validDirectHeader = (poNumber, override = {}) => ({
    po_number: poNumber,
    po_date: "2026-11-28",
    vendor_name: "TEST-4C direct Data API",
    document_total: "1.00",
    ...override,
  });
  for (const [label, values, code] of [
    ["NULL PO date", { po_date: null }, "23514"],
    ["NULL vendor", { vendor_name: null }, "23514"],
    ["blank vendor", { vendor_name: " \t " }, "23514"],
    ["NULL document total", { document_total: null }, "23514"],
    ["negative document total", { document_total: "-0.01" }, "23514"],
    ["blank extraction method", { extraction_method: " \t " }, "23514"],
    ["whitespace PO number", { po_number: " \t " }, "23514"],
    ["NULL PO number", { po_number: null }, "23502"],
  ]) {
    await test(`authenticated direct table INSERT rejects ${label}`, () => assertDataApiInsertRejected(
      creator1,
      "purchase_orders",
      validDirectHeader(`TEST-4C-${runId}-HEADER-${label.replaceAll(" ", "-").toUpperCase()}`, values),
      code,
    ));
  }

  let directMismatchPO = null;
  await test("direct table INSERT defaults extraction method and allows document-total mismatch", async () => {
    const poNumber = `TEST-4C-${runId}-DIRECT-MISMATCH`;
    const { data, error } = await creator1.supabase.from("purchase_orders").insert(validDirectHeader(poNumber, {
      document_total: "2.00",
    })).select("id, creator_id, po_number, status, extraction_method").single();
    if (error) throw error;
    directMismatchPO = data;
    testPOs.push({ id: data.id, poNumber: data.po_number, ownerEmail: creator1.email });
    assert(data.creator_id === creator1.userId && data.status === "DRAFT");
    assert(data.extraction_method === "manual_entry");
  });
  if (directMismatchPO) {
    await test("direct table INSERT rejects invalid line arithmetic but accepts matching arithmetic", async () => {
      const base = {
        purchase_order_id: directMismatchPO.id,
        line_number: 1,
        sku: "TEST-DIRECT",
        description: "Direct Data API arithmetic check",
        quantity: "0.005",
        unit_price: "1.00",
        line_total: "0.00",
      };
      await assertDataApiInsertRejected(creator1, "purchase_order_items", base);
      const { data, error } = await creator1.supabase.from("purchase_order_items").insert({
        ...base,
        line_total: "0.01",
      }).select("id, line_total").single();
      if (error) throw error;
      assert(data.line_total === 0.01 || data.line_total === "0.01");
      await assertDataApiUpdateRejected(creator1, "purchase_order_items", { line_total: "0.00" }, { id: data.id });
      await assertDataApiUpdateRejected(creator1, "purchase_orders", { vendor_name: " \t " }, { id: directMismatchPO.id });
    });
  }

  await test("Approver POST returns 403", async () => {
    const result = await api(approver, "/api/pos", { method: "POST", body: JSON.stringify(payload(`TEST-4C-${runId}-APPROVER`)) });
    assert(result.response.status === 403);
  });

  const created = await test("Creator POST succeeds with DRAFT, session owner and returned lines", async () => {
    const result = await api(creator1, "/api/pos", { method: "POST", body: JSON.stringify(payload(`TEST-4C-${runId}-C1`)) });
    assert(result.response.status === 201, `HTTP_${result.response.status}`);
    const body = remember(result.body);
    assert(body.purchaseOrder.status === "DRAFT");
    assert(body.purchaseOrder.creator_id === creator1.userId);
    assert(body.lineItems.length === 1);
    return body;
  });

  const second = await test("second Creator can create an isolated PO", async () => {
    const result = await api(creator2, "/api/pos", { method: "POST", body: JSON.stringify(payload(`TEST-4C-${runId}-C2`)) });
    assert(result.response.status === 201, `HTTP_${result.response.status}`);
    const body = remember(result.body);
    assert(body.purchaseOrder.creator_id === creator2.userId && body.purchaseOrder.status === "DRAFT");
    return body;
  });


  for (const [label, overrides, expectedCode] of [
    ["NULL PO date", { p_po_date: null }, "22023"],
    ["NULL document total", { p_document_total: null }, "22023"],
    ["excess document-total precision", { p_document_total: "1.001" }, "22003"],
    ["blank PO number", { p_po_number: " \t " }, "22023"],
    ["blank vendor name", { p_vendor_name: " \t " }, "22023"],
  ]) {
    await test(
      `direct RPC rejects ${label}`,
      () =>
        assertRpcRejected(
          creator1,
          `TEST-4C-${runId}-NULL-${label.replaceAll(" ", "-").toUpperCase()}`,
          overrides,
          expectedCode
        )
    );
  }


  for (const [label, item, expectedCode] of [
    ["zero quantity", { sku: "SKU", description: "test", quantity: "0.000", unit_price: "1.00", line_total: "0.00" }, "22023"],
    ["negative quantity", { sku: "SKU", description: "test", quantity: "-1.000", unit_price: "1.00", line_total: "0.00" }, "22023"],
    ["zero unit price", { sku: "SKU", description: "test", quantity: "1.000", unit_price: "0.00", line_total: "0.00" }, "22023"],
    ["excess quantity precision", { sku: "SKU", description: "test", quantity: "1.0001", unit_price: "1.00", line_total: "1.00" }, "22003"],
    ["excess monetary precision", { sku: "SKU", description: "test", quantity: "1.000", unit_price: "1.001", line_total: "1.00" }, "22003"],
    ["excess line-total precision", { sku: "SKU", description: "test", quantity: "1.000", unit_price: "1.00", line_total: "1.001" }, "22003"],
    ["invalid line arithmetic", { sku: "SKU", description: "test", quantity: "2.000", unit_price: "1.00", line_total: "1.99" }, "23514"],
  ]) {
    await test(`direct RPC rejects ${label}`, () => assertRpcRejected(creator1, `TEST-4C-${runId}-ITEM-${label.replaceAll(" ", "-").toUpperCase()}`, { p_items: [item] }, expectedCode));
  }

  await test("direct RPC accepts exact half-up line rounding", async () => {
    const poNumber = `TEST-4C-${runId}-HALF-UP`;
    const { data, error } = await creator1.supabase.rpc("create_purchase_order_with_items", directRpcInput(poNumber, {
      p_document_total: "0.01",
      p_items: [{ sku: "SKU", description: "Half paise rounds up", quantity: "0.005", unit_price: "1.00", line_total: "0.01" }],
    }));
    if (error) throw error;
    remember(data);
    assert(data.purchaseOrder.status === "DRAFT" && data.lineItems[0].line_total === "0.01");
  });

  await test("direct RPC saves a valid-line DRAFT with a document-total mismatch", async () => {
    const poNumber = `TEST-4C-${runId}-RPC-MISMATCH`;
    const { data, error } = await creator1.supabase.rpc("create_purchase_order_with_items", directRpcInput(poNumber, {
      p_document_total: "2.00",
      p_items: [{ sku: "SKU", description: "Printed lines total one rupee", quantity: "1.000", unit_price: "1.00", line_total: "1.00" }],
    }));
    if (error) throw error;
    remember(data);
    assert(data.purchaseOrder.status === "DRAFT");
    assert(data.purchaseOrder.document_total === "2.00" && data.lineItems[0].line_total === "1.00");
  });

  const leadPO = await test("lead1 creates an editable DRAFT PO", async () => {
    const result = await api(lead, "/api/pos", { method: "POST", body: JSON.stringify(payload(`TEST-4C-${runId}-LEAD`)) });
    assert(result.response.status === 201, `HTTP_${result.response.status}`);
    return remember(result.body);
  });
  if (leadPO) await test("lead1 can edit their own editable PO", async () => {
    const po = leadPO.purchaseOrder;
    const get = await api(lead, `/api/pos/${po.id}`);
    assert(get.response.status === 200);
    const result = await api(lead, `/api/pos/${po.id}`, { method: "PATCH", body: JSON.stringify({
      ...payload(po.po_number, { vendor_name: "TEST-4C lead edited" }),
      expected_updated_at: get.body.purchaseOrder.updated_at,
    }) });
    assert(result.response.status === 200, `HTTP_${result.response.status}`);
    assert(result.body.purchaseOrder.creator_id === lead.userId);
    remember(result.body);
  });

  await test("creator_id and status spoofing are rejected", async () => {
    const owner = await api(creator1, "/api/pos", { method: "POST", body: JSON.stringify(payload(`TEST-4C-${runId}-SPOOF`, { creator_id: creator2.userId })) });
    const status = await api(creator1, "/api/pos", { method: "POST", body: JSON.stringify(payload(`TEST-4C-${runId}-STATUS`, { status: "APPROVED" })) });
    assert(owner.response.status === 422 && status.response.status === 422);
  });

  if (created) {
    const po = created.purchaseOrder;
    await test("normalized duplicate PO number returns generic 409", async () => {
      const dupe = await api(creator2, "/api/pos", { method: "POST", body: JSON.stringify(payload(po.po_number.replaceAll("-", " - "))) });
      assert(dupe.response.status === 409);
      assert(/already exists/i.test(dupe.body?.error ?? ""));
      assert(!JSON.stringify(dupe.body).includes(creator1.email));
    });

    await test("Creator edits own DRAFT and atomically replaces lines", async () => {
      const get = await api(creator1, `/api/pos/${po.id}`);
      assert(get.response.status === 200);
      const body = {
        ...payload(po.po_number, { vendor_name: "TEST-4C edited vendor", items: [] }),
        expected_updated_at: get.body.purchaseOrder.updated_at,
      };
      const result = await api(creator1, `/api/pos/${po.id}`, { method: "PATCH", body: JSON.stringify(body) });
      assert(result.response.status === 200, `HTTP_${result.response.status}`);
      assert(result.body.purchaseOrder.vendor_name === "TEST-4C edited vendor");
      assert(result.body.purchaseOrder.status === "DRAFT" && result.body.lineItems.length === 0);
      assert(remember(result.body));
    });

    await test("cross-Creator cannot edit the PO or its lines", async () => {
      const get = await api(creator1, `/api/pos/${po.id}`);
      const edit = await api(creator2, `/api/pos/${po.id}`, {
        method: "PATCH",
        body: JSON.stringify({ ...payload(po.po_number, { items: [] }), expected_updated_at: get.body.purchaseOrder.updated_at }),
      });
      assert(edit.response.status === 404);
      assert((await api(creator2, `/api/pos/${po.id}`)).response.status === 404);
    });
    await test("Approver cannot edit PO content", async () => {
      const get = await api(creator1, `/api/pos/${po.id}`);
      const result = await api(approver, `/api/pos/${po.id}`, {
        method: "PATCH",
        body: JSON.stringify({ ...payload(po.po_number), expected_updated_at: get.body.purchaseOrder.updated_at }),
      });
      assert(result.response.status === 403);
    });
    await test("PATCH status and ownership fields are rejected", async () => {
      const get = await api(creator1, `/api/pos/${po.id}`);
      const base = { ...payload(po.po_number), expected_updated_at: get.body.purchaseOrder.updated_at };
      const status = await api(creator1, `/api/pos/${po.id}`, { method: "PATCH", body: JSON.stringify({ ...base, status: "APPROVED" }) });
      const owner = await api(creator1, `/api/pos/${po.id}`, { method: "PATCH", body: JSON.stringify({ ...base, creator_id: creator2.userId }) });
      assert(status.response.status === 422 && owner.response.status === 422);
    });
  }

  await test("mismatched printed total remains saveable as DRAFT", async () => {
    const mismatch = payload(`TEST-4C-${runId}-MISMATCH`, {
      document_total: "142500.00",
      items: [
        { sku: "MC-001", description: "Body Wash 200ml", quantity: "500", unit_price: "120.00", line_total: "60000.00" },
        { sku: "MC-014", description: "Coffee Face Scrub 100g", quantity: "300", unit_price: "95.00", line_total: "28500.00" },
        { sku: "HY-203", description: "Sunscreen SPF50 50ml", quantity: "200", unit_price: "180.00", line_total: "36000.00" },
      ],
    });
    const result = await api(lead, "/api/pos", { method: "POST", body: JSON.stringify(mismatch) });
    assert(result.response.status === 201, `HTTP_${result.response.status}`);
    remember(result.body);
    assert(result.body.purchaseOrder.status === "DRAFT");
    assert(result.body.purchaseOrder.document_total === "142500.00");
    assert(result.body.lineItems.length === 3);
  });

  const submittedOtherId = process.env.PO_TEST_CREATOR1_SUBMITTED_ID;
  if (!submittedOtherId) {
    results.push({ name: "lead1 direct RPC edit of creator1 SUBMITTED PO returns not_found", status: "UNTESTED", reason: "PO_TEST_CREATOR1_SUBMITTED_ID not configured" });
    console.log("UNTESTED lead1 direct RPC edit of creator1 SUBMITTED PO returns not_found (PO_TEST_CREATOR1_SUBMITTED_ID not configured)");
  } else {
    await test("lead1 direct RPC edit of creator1 SUBMITTED PO returns not_found", async () => {
      const visible = await api(lead, `/api/pos/${submittedOtherId}`);
      assert(visible.response.status === 200, `HTTP_${visible.response.status}`);
      assert(visible.body.purchaseOrder.creator_id === creator1.userId && visible.body.purchaseOrder.status === "SUBMITTED", "FIXTURE_OWNER_OR_STATUS_MISMATCH");
      const { data, error } = await lead.supabase.rpc("update_purchase_order_with_items", {
        p_id: submittedOtherId,
        p_expected_updated_at: visible.body.purchaseOrder.updated_at,
        p_po_number: visible.body.purchaseOrder.po_number,
        p_po_date: visible.body.purchaseOrder.po_date,
        p_vendor_name: visible.body.purchaseOrder.vendor_name,
        p_document_total: String(visible.body.purchaseOrder.document_total),
        p_items: visible.body.lineItems.map((line) => ({ sku: line.sku, description: line.description, quantity: String(line.quantity), unit_price: String(line.unit_price), line_total: String(line.line_total) })),
      });
      if (error) throw error;
      assert(data?.outcome === "not_found", "FOREIGN_PO_WAS_NOT_HIDDEN_FROM_UPDATE_RPC");
    });
  }

  await test("atomic create rolls back header when a child row violates a database constraint", async () => {
    const poNumber = `TEST-4C-${runId}-ATOMIC`;
    const { error } = await creator1.supabase.rpc("create_purchase_order_with_items", {
      p_po_number: poNumber,
      p_po_date: "2026-11-28",
      p_vendor_name: "TEST-4C atomic rollback",
      p_document_total: "1.00",
      p_items: [{ sku: "TEST", description: "Invalid quantity", quantity: "-1.000", unit_price: "1.00", line_total: "1.00" }],
    });
    assert(Boolean(error), "INVALID_CHILD_WAS_ACCEPTED");
    const { data, error: queryError } = await creator1.supabase.from("purchase_orders").select("id").eq("po_number", poNumber);
    if (queryError) throw queryError;
    assert(data.length === 0, "PARTIAL_HEADER_REMAINS");
  });

  for (const [status, envName] of [["REJECTED", "PO_TEST_REJECTED_ID"], ["SUBMITTED", "PO_TEST_SUBMITTED_ID"], ["APPROVED", "PO_TEST_APPROVED_ID"]]) {
    const id = process.env[envName];
    if (!id) {
      results.push({ name: `Creator edit behavior for ${status} PO`, status: "UNTESTED", reason: `${envName} not configured` });
      console.log(`UNTESTED Creator edit behavior for ${status} PO (${envName} not configured)`);
      continue;
    }
    await test(`Creator edit behavior for ${status} PO`, async () => {
      const get = await api(creator1, `/api/pos/${id}`);
      assert(get.response.status === 200, `HTTP_${get.response.status}`);
      assert(get.body.purchaseOrder.status === status, "FIXTURE_STATUS_MISMATCH");
      const current = get.body.purchaseOrder;
      const body = {
        po_number: current.po_number,
        po_date: current.po_date,
        vendor_name: current.vendor_name,
        document_total: String(current.document_total),
        items: (get.body.lineItems ?? []).map((line) => ({
          sku: line.sku, description: line.description, quantity: String(line.quantity),
          unit_price: String(line.unit_price), line_total: String(line.line_total),
        })),
        expected_updated_at: current.updated_at,
      };
      const edit = await api(creator1, `/api/pos/${id}`, { method: "PATCH", body: JSON.stringify(body) });
      if (status === "REJECTED") assert(edit.response.status === 200, `HTTP_${edit.response.status}`);
      else assert(edit.response.status === 409, `HTTP_${edit.response.status}`);
    });
  }

  for (const actor of users.values()) {
    try { await actor.supabase.auth.signOut(); } catch { /* Never log session content. */ }
  }

  const counts = Object.fromEntries(["PASSED", "FAILED", "UNTESTED"].map((status) => [status, results.filter((result) => result.status === status).length]));
  console.log(`SUMMARY passed=${counts.PASSED} failed=${counts.FAILED} untested=${counts.UNTESTED}`);
  console.log("No data was deleted automatically. Review exact cleanup targets:");
  for (const po of testPOs) console.log(`PO_ID=${po.id} PO_NUMBER=${po.poNumber} OWNER_EMAIL=${po.ownerEmail}`);
  console.log("Remove only these TEST-4C rows and their line items after checking ownership and PO number.");
  if (counts.FAILED) process.exitCode = 1;
} catch (error) {
  console.log(`HARNESS STOPPED (${safeCode(error)}). No credential, token, or response body was printed.`);
  console.log(`Created test PO count=${testPOs.length}; no automatic cleanup was performed.`);
  for (const po of testPOs) console.log(`PO_ID=${po.id} PO_NUMBER=${po.poNumber} OWNER_EMAIL=${po.ownerEmail}`);
  process.exitCode = 1;
}
