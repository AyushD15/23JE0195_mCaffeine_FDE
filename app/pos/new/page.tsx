import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { POForm } from "@/components/po/po-form";

export default async function NewPurchaseOrderPage() {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (error || !claims || typeof claims.sub !== "string") redirect("/login");
  const { data: roles, error: roleError } = await supabase.from("user_roles").select("role").eq("user_id", claims.sub);
  if (roleError) return <main className="mx-auto max-w-3xl px-6 py-12"><p role="alert" className="rounded-xl bg-red-50 p-4 text-sm text-red-800">Your permissions could not be checked. Please try again.</p></main>;
  if (!(roles ?? []).some((row) => row.role === "CREATOR")) redirect("/dashboard");

  return <main className="min-h-screen px-5 py-8 sm:px-8 sm:py-12">
    <div className="mx-auto max-w-5xl">
      <Link href="/dashboard" className="text-sm font-medium text-[var(--green)] hover:underline">← Dashboard</Link>
      <p className="mt-7 text-xs font-semibold uppercase tracking-[0.16em] text-[var(--muted)]">Purchase order workspace</p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight">Create a purchase order</h1>
      <p className="mt-2 text-sm leading-6 text-[var(--muted)]">Save as a draft. You can correct financial differences before the submission workflow is available.</p>
      <div className="mt-8"><POForm mode="create" /></div>
    </div>
  </main>;
}
