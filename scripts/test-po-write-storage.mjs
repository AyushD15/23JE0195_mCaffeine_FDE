import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createClient } from "@supabase/supabase-js";

const BUCKET = "purchase-order-pdfs";
const ACCOUNTS = [
  { key: "creator1", email: "creator1@example.com", passwordEnv: "TEST_CREATOR1_PASSWORD", creator: true },
  { key: "creator2", email: "creator2@example.com", passwordEnv: "TEST_CREATOR2_PASSWORD", creator: true },
  { key: "approver1", email: "approver1@example.com", passwordEnv: "TEST_APPROVER1_PASSWORD", creator: false },
  { key: "lead1", email: "lead1@example.com", passwordEnv: "TEST_LEAD1_PASSWORD", creator: true },
];
const REQUIRED_ENV = [
  "NEXT_PUBLIC_SUPABASE_URL",
  "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
  ...ACCOUNTS.map((account) => account.passwordEnv),
];
const results = [];
const sessions = new Map();
const knownUserEmails = new Map();
const createdPOs = new Map();
const runId = randomUUID().replaceAll("-", "").toUpperCase();
const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");

function safeCode(error) {
  if (error && typeof error.code === "string" && /^[A-Z0-9_-]+$/i.test(error.code)) return error.code;
  if (error && Number.isInteger(error.status)) return `HTTP_${error.status}`;
  return "REQUEST_FAILED";
}

function check(condition, code = "ASSERTION_FAILED") {
  if (!condition) {
    const error = new Error("check failed");
    error.code = code;
    throw error;
  }
}

async function test(name, action, ready = true) {
  if (!ready) {
    results.push({ name, status: "UNTESTED", reason: "prerequisite unavailable" });
    console.log(`UNTESTED ${name}`);
    return null;
  }

  try {
    const value = await action();
    results.push({ name, status: "PASSED" });
    console.log(`PASSED ${name}`);
    return value ?? true;
  } catch (error) {
    results.push({ name, status: "FAILED", reason: safeCode(error) });
    console.log(`FAILED ${name} (${safeCode(error)})`);
    return null;
  }
}

function trackPO(row, fallbackOwnerEmail) {
  if (!row?.id || !row?.po_number) return;
  createdPOs.set(row.id, {
    id: row.id,
    poNumber: row.po_number,
    ownerEmail: knownUserEmails.get(row.creator_id) ?? fallbackOwnerEmail ?? "REVIEW_OWNER",
    storagePath: row.storagePath ?? row.pdf_storage_path ?? null,
  });
}

function trackRows(rows, fallbackOwnerEmail) {
  for (const row of Array.isArray(rows) ? rows : rows ? [rows] : []) trackPO(row, fallbackOwnerEmail);
}

async function queryPO(client, id) {
  return client.from("purchase_orders")
    .select("id, creator_id, po_number, status, vendor_name, pdf_storage_path")
    .eq("id", id)
    .maybeSingle();
}

async function createDraft(accountKey, suffix) {
  const actor = sessions.get(accountKey);
  const poNumber = `TEST-4B-${runId}-${suffix}`;
  const { data, error } = await actor.client
    .from("purchase_orders")
    .insert({
      po_number: poNumber,
      po_date: new Date().toISOString().slice(0, 10),
      vendor_name: `TEST-4B runtime verification ${suffix}`,
      document_total: "1.00",
      extraction_method: "manual_entry",
    })
    .select("id, creator_id, po_number, status, vendor_name, pdf_storage_path")
    .single();
  if (data) trackPO(data, actor.email);
  if (error) throw error;
  check(Boolean(data?.id));
  return data;
}

async function addLineItem(accountKey, purchaseOrderId, lineNumber = 1) {
  const actor = sessions.get(accountKey);
  const { data, error } = await actor.client
    .from("purchase_order_items")
    .insert({
      purchase_order_id: purchaseOrderId,
      line_number: lineNumber,
      sku: `TEST-4B-${accountKey.toUpperCase()}`,
      description: `TEST-4B runtime line ${lineNumber}`,
      quantity: "1.000",
      unit_price: "1.00",
      line_total: "1.00",
    })
    .select("id, purchase_order_id, line_number, description")
    .single();
  if (error) throw error;
  check(Boolean(data?.id));
  return data;
}

function printSummary() {
  const counts = Object.fromEntries(["PASSED", "FAILED", "UNTESTED"].map((status) => [
    status,
    results.filter((result) => result.status === status).length,
  ]));
  console.log(`SUMMARY passed=${counts.PASSED} failed=${counts.FAILED} untested=${counts.UNTESTED}`);
  console.log("TEST POs WERE NOT DELETED. Exact cleanup targets:");
  if (createdPOs.size === 0) console.log("(none created)");
  for (const po of createdPOs.values()) {
    console.log(`PO_ID=${po.id} PO_NUMBER=${po.poNumber} OWNER_EMAIL=${po.ownerEmail}`);
    // The full storage path includes the owner UUID; it is printed only for the
    // one upload fixture below, after that path has been constructed.
    if (po.poNumber.endsWith("-C1") && po.storagePath) {
      console.log(`STORAGE_BUCKET=${BUCKET} STORAGE_PATH=${po.storagePath}`);
    }
  }
  if (counts.FAILED > 0) process.exitCode = 1;
}

async function main() {
  const missing = REQUIRED_ENV.filter((name) => !process.env[name]?.trim());
  if (missing.length) {
    console.log(`HARNESS NOT RUN. Missing process environment variable(s): ${missing.join(", ")}`);
    console.log("No credentials were read from .env.local and no network requests were made.");
    process.exitCode = 2;
    return;
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  let privilegedKey = publishableKey.startsWith("sb_secret_");
  try {
    const payload = publishableKey.split(".")[1];
    if (payload) privilegedKey ||= JSON.parse(Buffer.from(payload, "base64url").toString("utf8")).role === "service_role";
  } catch {
    // Non-JWT publishable keys are expected; malformed credentials are rejected
    // by the client without printing their value.
  }
  if (privilegedKey) {
    console.log("HARNESS NOT RUN. The publishable-key variable contains a privileged service credential.");
    process.exitCode = 2;
    return;
  }

  let parsedUrl;
  try {
    parsedUrl = new URL(url);
    check(parsedUrl.protocol === "https:" || parsedUrl.hostname === "localhost");
  } catch {
    console.log("HARNESS NOT RUN. Supabase URL is not a valid HTTP(S) URL.");
    process.exitCode = 2;
    return;
  }

  const baseClientOptions = {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  };
  for (const account of ACCOUNTS) {
    const client = createClient(url, publishableKey, baseClientOptions);
    await test(`sign in with ${account.key} authenticated session`, async () => {
      const { data, error } = await client.auth.signInWithPassword({
        email: account.email,
        password: process.env[account.passwordEnv],
      });
      if (error) throw error;
      check(Boolean(data.user?.id));
      knownUserEmails.set(data.user.id, account.email);
      sessions.set(account.key, { client, id: data.user.id, email: account.email, creator: account.creator });
    });
  }

  const c1 = sessions.get("creator1");
  const c2 = sessions.get("creator2");
  const approver = sessions.get("approver1");
  const lead = sessions.get("lead1");
  const c1PO = await test("Creator inserts a DRAFT PO", () => createDraft("creator1", "C1"), Boolean(c1));
  const c2PO = await test("second Creator inserts an isolated DRAFT PO", () => createDraft("creator2", "C2"), Boolean(c2));
  const leadPO = await test("dual-role Creator inserts a DRAFT PO", () => createDraft("lead1", "LEAD1"), Boolean(lead));

  await test("creator_id defaults to the authenticated auth.uid()", async () => {
    const { data, error } = await queryPO(c1.client, c1PO.id);
    if (error) throw error;
    check(data?.creator_id === c1.id);
  }, Boolean(c1 && c1PO));
  await test("status defaults to DRAFT", async () => {
    const { data, error } = await queryPO(c1.client, c1PO.id);
    if (error) throw error;
    check(data?.status === "DRAFT");
  }, Boolean(c1 && c1PO));

  for (const [name, payload, key, ready] of [
    ["explicit creator_id on insert is denied", { creator_id: c2?.id, po_number: `TEST-4B-${runId}-FORGE-OWNER`, vendor_name: "TEST" }, "creator1", Boolean(c1 && c2)],
    ["explicit status on insert is denied", { po_number: `TEST-4B-${runId}-FORGE-STATUS`, status: "APPROVED", vendor_name: "TEST" }, "creator1", Boolean(c1)],
    ["Approver cannot insert a PO", { po_number: `TEST-4B-${runId}-APPROVER-INSERT`, vendor_name: "TEST" }, "approver1", Boolean(approver)],
  ]) {
    const actor = sessions.get(key);
    await test(name, async () => {
      const { data, error } = await actor.client.from("purchase_orders").insert(payload)
        .select("id, creator_id, po_number, status, vendor_name, pdf_storage_path").maybeSingle();
      if (data) trackPO(data, actor.email);
      check(Boolean(error), "UNEXPECTED_WRITE_ACCEPTED");
    }, Boolean(actor && ready));
  }

  await test("Creator edits own DRAFT PO", async () => {
    const { data, error } = await c1.client.from("purchase_orders")
      .update({ vendor_name: `TEST-4B updated ${runId}` }).eq("id", c1PO.id)
      .select("id, creator_id, po_number, status, vendor_name, pdf_storage_path");
    if (data) trackRows(data, c1.email);
    if (error) throw error;
    check(data?.length === 1 && data[0].vendor_name === `TEST-4B updated ${runId}`);
  }, Boolean(c1 && c1PO));

  await test("Creator cannot edit another Creator's PO", async () => {
    const { data, error } = await c2.client.from("purchase_orders")
      .update({ vendor_name: "TEST-4B unauthorized edit" }).eq("id", c1PO.id)
      .select("id, creator_id, po_number, status, vendor_name, pdf_storage_path");
    if (data) trackRows(data, c1.email);
    check(Boolean(error) || data?.length === 0);
    const ownerRead = await queryPO(c1.client, c1PO.id);
    if (ownerRead.error) throw ownerRead.error;
    check(ownerRead.data?.vendor_name === `TEST-4B updated ${runId}`);
  }, Boolean(c1 && c2 && c1PO));

  for (const [name, patch] of [
    ["Creator cannot change PO status", { status: "APPROVED" }],
    ["Creator cannot change PO ownership", { creator_id: c2?.id }],
  ]) {
    await test(name, async () => {
      const { data, error } = await c1.client.from("purchase_orders").update(patch)
        .eq("id", c1PO.id).select("id, creator_id, po_number, status, vendor_name, pdf_storage_path");
      if (data) trackRows(data, c1.email);
      check(Boolean(error), "UNEXPECTED_WRITE_ACCEPTED");
    }, Boolean(c1 && c2 && c1PO));
  }

  await test("Approver cannot edit a DRAFT PO", async () => {
    const { data, error } = await approver.client.from("purchase_orders")
      .update({ vendor_name: "TEST-4B approver edit" }).eq("id", c1PO.id)
      .select("id, creator_id, po_number, status, vendor_name, pdf_storage_path");
    if (data) trackRows(data, c1.email);
    check(Boolean(error) || data?.length === 0);
    const ownerRead = await queryPO(c1.client, c1PO.id);
    if (ownerRead.error) throw ownerRead.error;
    check(ownerRead.data?.vendor_name === `TEST-4B updated ${runId}`);
  }, Boolean(c1 && approver && c1PO));

  await test("Creator cannot read another Creator's PO", async () => {
    const { data, error } = await queryPO(c2.client, c1PO.id);
    check(Boolean(error) || data === null);
  }, Boolean(c1 && c2 && c1PO));

  const c1Item = await test("Creator adds a line item to own DRAFT PO", () => addLineItem("creator1", c1PO.id), Boolean(c1 && c1PO));
  const c2Item = await test("second Creator adds a line item to own DRAFT PO", () => addLineItem("creator2", c2PO.id), Boolean(c2 && c2PO));
  await test("Creator updates own line item", async () => {
    const { data, error } = await c1.client.from("purchase_order_items")
      .update({ description: `TEST-4B updated line ${runId}` }).eq("id", c1Item.id)
      .select("id, purchase_order_id, line_number, description");
    if (error) throw error;
    check(data?.length === 1 && data[0].description === `TEST-4B updated line ${runId}`);
  }, Boolean(c1 && c1Item));

  await test("line-item reads follow parent PO visibility", async () => {
    const own = await c1.client.from("purchase_order_items").select("id").eq("id", c1Item.id);
    const otherCreator = await c2.client.from("purchase_order_items").select("id").eq("id", c1Item.id);
    const approverDraft = await approver.client.from("purchase_order_items").select("id").eq("id", c1Item.id);
    if (own.error || otherCreator.error || approverDraft.error) throw own.error ?? otherCreator.error ?? approverDraft.error;
    check(own.data?.length === 1 && otherCreator.data?.length === 0 && approverDraft.data?.length === 0);
    const c2Own = await c2.client.from("purchase_order_items").select("id").eq("id", c2Item.id);
    if (c2Own.error) throw c2Own.error;
    check(c2Own.data?.length === 1);
  }, Boolean(c1 && c2 && approver && c1Item && c2Item));

  await test("cross-Creator line-item INSERT is denied", async () => {
    const { data, error } = await c2.client.from("purchase_order_items").insert({
      purchase_order_id: c1PO.id,
      line_number: 99,
      sku: "TEST-4B-CROSS",
      description: "TEST-4B cross-owner insert attempt",
      quantity: "1.000",
      unit_price: "1.00",
      line_total: "1.00",
    }).select("id").maybeSingle();
    check(Boolean(error) || data === null);
  }, Boolean(c1 && c2 && c1PO));

  await test("cross-Creator line-item UPDATE and DELETE are denied", async () => {
    const update = await c2.client.from("purchase_order_items").update({ description: "TEST-4B forbidden" })
      .eq("id", c1Item.id).select("id");
    check(Boolean(update.error) || update.data?.length === 0);
    const deletion = await c2.client.from("purchase_order_items").delete()
      .eq("id", c1Item.id).select("id");
    check(Boolean(deletion.error) || deletion.data?.length === 0);
    const ownerRead = await c1.client.from("purchase_order_items").select("id, description")
      .eq("id", c1Item.id).maybeSingle();
    if (ownerRead.error) throw ownerRead.error;
    check(ownerRead.data?.description === `TEST-4B updated line ${runId}`);
  }, Boolean(c1 && c2 && c1Item));

  await test("Approver cannot INSERT, UPDATE, or DELETE line items", async () => {
    const insert = await approver.client.from("purchase_order_items").insert({
      purchase_order_id: c1PO.id,
      line_number: 98,
      sku: "TEST-4B-APPROVER",
      description: "TEST-4B approver insert attempt",
      quantity: "1.000",
      unit_price: "1.00",
      line_total: "1.00",
    }).select("id").maybeSingle();
    check(Boolean(insert.error) || insert.data === null);
    const update = await approver.client.from("purchase_order_items").update({ description: "TEST-4B forbidden" })
      .eq("id", c1Item.id).select("id");
    check(Boolean(update.error) || update.data?.length === 0);
    const deletion = await approver.client.from("purchase_order_items").delete()
      .eq("id", c1Item.id).select("id");
    check(Boolean(deletion.error) || deletion.data?.length === 0);
    const ownerRead = await c1.client.from("purchase_order_items").select("id").eq("id", c1Item.id);
    if (ownerRead.error) throw ownerRead.error;
    check(ownerRead.data?.length === 1);
  }, Boolean(c1 && approver && c1PO && c1Item));

  await test("Creator deletes own line item", async () => {
    const { data, error } = await c1.client.from("purchase_order_items").delete()
      .eq("id", c1Item.id).select("id");
    if (error) throw error;
    check(data?.length === 1 && data[0].id === c1Item.id);
  }, Boolean(c1 && c1Item));

  const samplePath = resolve(root, "test-data", "sample_1_digital.pdf");
  let samplePdf = null;
  try {
    samplePdf = await readFile(samplePath);
  } catch {
    // Storage upload checks will be reported as untested below.
  }
  const storagePath = c1 && c1PO ? `${c1.id}/${c1PO.id}/original.pdf` : null;
  if (c1PO && c1 && storagePath) {
    c1PO.storagePath = storagePath;
    trackPO(c1PO, c1.email);
  }

  await test("Storage bucket is private with exact size and MIME settings", async () => {
    const { data, error } = await c1.client.storage.getBucket(BUCKET);
    if (error) throw error;
    check(data?.public === false);
    check(Number(data?.file_size_limit) === 5_242_880);
    check(Array.isArray(data?.allowed_mime_types) && data.allowed_mime_types.length === 1 && data.allowed_mime_types[0] === "application/pdf");
  }, Boolean(c1));

  await test("PO storage reference accepts only its deterministic internal path", async () => {
    const invalid = await c1.client.from("purchase_orders").update({ pdf_storage_path: "https://example.invalid/file.pdf" })
      .eq("id", c1PO.id).select("id");
    check(Boolean(invalid.error), "UNEXPECTED_EXTERNAL_PATH_ACCEPTED");
    const valid = await c1.client.from("purchase_orders").update({ pdf_storage_path: storagePath })
      .eq("id", c1PO.id).select("id, pdf_storage_path");
    if (valid.error) throw valid.error;
    check(valid.data?.length === 1 && valid.data[0].pdf_storage_path === storagePath);
  }, Boolean(c1 && c1PO && storagePath));

  const uploaded = await test("Creator uploads sample_1_digital.pdf to own editable PO", async () => {
    const { data, error } = await c1.client.storage.from(BUCKET).upload(storagePath, samplePdf, {
      contentType: "application/pdf",
      upsert: false,
    });
    if (error) throw error;
    check(data?.path === storagePath);
  }, Boolean(c1 && c1PO && storagePath && samplePdf));
  if (!samplePdf) {
    results.push({ name: "sample_1_digital.pdf upload", status: "UNTESTED", reason: "sample file unavailable" });
    console.log("UNTESTED sample_1_digital.pdf upload (file unavailable)");
  }

  if (uploaded && samplePdf) {
    await test("Creator retrieves their own original PDF", async () => {
      const { data, error } = await c1.client.storage.from(BUCKET).download(storagePath);
      if (error) throw error;
      check(Buffer.compare(Buffer.from(await data.arrayBuffer()), samplePdf) === 0);
    });
    await test("another Creator cannot retrieve the original PDF", async () => {
      const { data, error } = await c2.client.storage.from(BUCKET).download(storagePath);
      check(Boolean(error) && data === null, "UNAUTHORIZED_DOWNLOAD_SUCCEEDED");
    }, Boolean(c2));
    await test("Approver cannot retrieve a PDF attached to a DRAFT PO", async () => {
      const { data, error } = await approver.client.storage.from(BUCKET).download(storagePath);
      check(Boolean(error) && data === null, "UNAUTHORIZED_DOWNLOAD_SUCCEEDED");
    }, Boolean(approver));

    const anonClient = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, baseClientOptions);
    await test("anonymous user cannot retrieve the original PDF", async () => {
      const { data, error } = await anonClient.storage.from(BUCKET).download(storagePath);
      check(Boolean(error) && data === null, "ANONYMOUS_DOWNLOAD_SUCCEEDED");
    });
    await test("Creator cannot overwrite the original PDF", async () => {
      const { data, error } = await c1.client.storage.from(BUCKET).upload(storagePath, samplePdf, {
        contentType: "application/pdf",
        upsert: true,
      });
      check(Boolean(error) && data === null, "OVERWRITE_SUCCEEDED");
    });
  } else {
    for (const name of [
      "Creator retrieves their own original PDF",
      "another Creator cannot retrieve the original PDF",
      "Approver cannot retrieve a PDF attached to a DRAFT PO",
      "anonymous user cannot retrieve the original PDF",
      "Creator cannot overwrite the original PDF",
    ]) {
      results.push({ name, status: "UNTESTED", reason: "upload did not succeed" });
      console.log(`UNTESTED ${name} (upload did not succeed)`);
    }
  }

  for (const actor of sessions.values()) {
    try { await actor.client.auth.signOut(); } catch { /* No session token is logged. */ }
  }
  printSummary();
}

main().catch((error) => {
  console.log(`HARNESS FAILED (${safeCode(error)}). No credentials or response bodies were printed.`);
  printSummary();
  process.exitCode = 1;
});
