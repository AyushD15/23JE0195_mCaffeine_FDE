import Link from "next/link";
import { signIn } from "@/app/login/actions";

type LoginPageProps = {
  searchParams: Promise<{ error?: string }>;
};

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const { error } = await searchParams;

  return (
    <main className="grid min-h-screen place-items-center px-6 py-12">
      <section className="w-full max-w-md rounded-3xl border border-[var(--line)] bg-white p-8 shadow-sm sm:p-10">
        <Link href="/" className="text-sm font-semibold tracking-wide text-[var(--green)]">
          PEP BRANDS <span className="font-normal text-[var(--muted)]">/ OPERATIONS</span>
        </Link>
        <p className="mt-10 text-xs font-semibold uppercase tracking-[0.16em] text-[var(--muted)]">
          Purchase order workspace
        </p>
        <h1 className="mt-3 text-3xl font-semibold tracking-tight">Sign in</h1>
        <p className="mt-2 text-sm leading-6 text-[var(--muted)]">
          Use your assigned work email and password to continue.
        </p>

        <form action={signIn} className="mt-8 space-y-5">
          <div>
            <label htmlFor="email" className="mb-2 block text-sm font-medium">Email</label>
            <input
              id="email"
              name="email"
              type="email"
              autoComplete="username"
              required
              className="w-full rounded-xl border border-[var(--line)] bg-white px-4 py-3 text-sm outline-none focus:border-[var(--green)] focus:ring-2 focus:ring-[#174d3920]"
            />
          </div>
          <div>
            <label htmlFor="password" className="mb-2 block text-sm font-medium">Password</label>
            <input
              id="password"
              name="password"
              type="password"
              autoComplete="current-password"
              required
              className="w-full rounded-xl border border-[var(--line)] bg-white px-4 py-3 text-sm outline-none focus:border-[var(--green)] focus:ring-2 focus:ring-[#174d3920]"
            />
          </div>
          {error === "invalid-credentials" && (
            <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800">
              Email or password is incorrect. Please try again.
            </p>
          )}
          <button
            type="submit"
            className="w-full rounded-xl bg-[var(--green)] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[var(--green-dark)] focus:outline-none focus:ring-2 focus:ring-[var(--green)] focus:ring-offset-2"
          >
            Sign in
          </button>
        </form>

        <Link href="/" className="mt-6 inline-block text-sm text-[var(--muted)] hover:text-[var(--green)]">
          Back to home
        </Link>
      </section>
    </main>
  );
}
