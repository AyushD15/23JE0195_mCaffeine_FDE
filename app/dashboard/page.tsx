import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { signOut } from "@/app/dashboard/actions";

export default async function DashboardPage() {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  const claims = data?.claims;

  if (error || !claims || typeof claims.sub !== "string") {
    redirect("/login");
  }

  const email = typeof claims.email === "string" ? claims.email : "Signed-in user";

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
        <div className="mt-10 rounded-2xl bg-[#f5f7f1] p-6">
          <h2 className="font-semibold">Your workspace is ready</h2>
          <p className="mt-2 text-sm leading-6 text-[var(--muted)]">
            Purchase order features will appear here in a later milestone.
          </p>
        </div>
      </section>
    </main>
  );
}
