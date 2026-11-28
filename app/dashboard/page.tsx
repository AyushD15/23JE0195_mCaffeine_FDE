import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { signOut } from "@/app/dashboard/actions";
import Link from "next/link";
import { displayINR, displayPODate, displayTimestamp } from "@/lib/po/presentation";

export default async function DashboardPage() {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  const claims = data?.claims;

  if (error || !claims || typeof claims.sub !== "string") {
    redirect("/login");
  }

  const email = typeof claims.email === "string" ? claims.email : "Signed-in user";
  const userId = claims.sub;
  const { data: roleRows, error: rolesError } = await supabase
    .from("user_roles")
    .select("role")
    .eq("user_id", userId);
  const roles = (roleRows ?? []).map((row) => row.role).filter((role) => role === "CREATOR" || role === "APPROVER");
  const { data: orders, error: ordersError } = await supabase
    .from("purchase_orders")
    .select("id, creator_id, po_number, po_date, vendor_name, document_total, status, created_at")
    .order("created_at", { ascending: false });
  const loadError = Boolean(rolesError || ordersError);
  const canCreate = roles.includes("CREATOR");

  return (
    <main className="min-h-screen px-6 py-12">
      <section className="mx-auto max-w-4xl rounded-3xl border border-[var(--line)] bg-white p-8 shadow-sm sm:p-10">
        <div className="flex flex-col justify-between gap-6 sm:flex-row sm:items-start">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--muted)]">
              Purchase order workspace
            </p>
            <h1 className="mt-3 text-3xl font-semibold tracking-tight">Dashboard</h1>
            <p className="mt-3 text-sm text-[var(--muted)]">
              Signed in as <span className="font-medium text-[var(--ink)]">{email}</span>
            </p>
          </div>
          <form action={signOut}>
            <button
              type="submit"
              className="rounded-xl border border-[var(--line)] px-4 py-2.5 text-sm font-semibold transition hover:border-[var(--green)] hover:text-[var(--green)]"
            >
              Sign out
            </button>
          </form>
        </div>
        <div className="mt-10 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-xl font-semibold">{roles.includes("APPROVER") && !roles.includes("CREATOR") ? "Review queue" : "Purchase orders"}</h2>
            <p className="mt-1 text-sm text-[var(--muted)]">{roles.includes("APPROVER") && !roles.includes("CREATOR") ? "Submitted orders ready for review." : "Orders visible to your assigned roles. Submitted orders can be reviewed from their detail page."}</p>
          </div>
          {canCreate && <Link href="/pos/new" className="inline-flex justify-center rounded-xl bg-[var(--green)] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[var(--green-dark)]">Create PO</Link>}
        </div>
        {loadError ? (
          <p role="alert" className="mt-6 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">Purchase orders could not be loaded. Please try again.</p>
        ) : (orders ?? []).length === 0 ? (
          <p className="mt-6 rounded-2xl bg-[#f5f7f1] p-6 text-sm text-[var(--muted)]">No purchase orders yet.</p>
        ) : (
          <div className="mt-6 overflow-x-auto rounded-2xl border border-[var(--line)]">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead className="bg-[#f5f7f1] text-xs uppercase tracking-wide text-[var(--muted)]">
                <tr>{["PO number", "Vendor", "PO date", "Document total", "Status", "Created"].map((label) => <th key={label} className="px-4 py-3 font-semibold">{label}</th>)}</tr>
              </thead>
              <tbody className="divide-y divide-[var(--line)] bg-white">
                {(orders ?? []).map((order) => {
                  const editable = order.creator_id === userId && roles.includes("CREATOR") && (order.status === "DRAFT" || order.status === "REJECTED");
                  return <tr key={order.id}>
                    <td className="px-4 py-4 font-medium"><Link className="text-[var(--green)] hover:underline" href={`/pos/${order.id}`}>{order.po_number}</Link></td>
                    <td className="px-4 py-4">{order.vendor_name ?? "—"}</td>
                    <td className="px-4 py-4">{displayPODate(order.po_date)}</td>
                    <td className="px-4 py-4">{displayINR(order.document_total)}</td>
                    <td className="px-4 py-4"><span className="rounded-full bg-[#f1f4ed] px-2.5 py-1 text-xs font-semibold">{order.status}</span>{editable && <span className="ml-2 text-xs text-[var(--muted)]">Editable</span>}</td>
                    <td className="px-4 py-4">{displayTimestamp(order.created_at)}</td>
                  </tr>;
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </main>
  );
}
