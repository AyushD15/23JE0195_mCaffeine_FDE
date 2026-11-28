import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";

export type AuthenticatedContext = {
  supabase: SupabaseClient;
  user: {
    id: string;
    email: string | null;
  };
};

export type AuthGuardResult =
  | { ok: true; context: AuthenticatedContext }
  | { ok: false; response: Response };

function jsonError(status: number, error: string): Response {
  return Response.json(
    { error },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}

function safeErrorCode(error: unknown): string | undefined {
  if (typeof error !== "object" || error === null || !("code" in error)) {
    return undefined;
  }

  const code = error.code;
  return typeof code === "string" && /^[A-Z0-9_]+$/.test(code) ? code : undefined;
}

export function logAuthorizationError(event: string, error: unknown): void {
  console.error(
    JSON.stringify({
      level: "error",
      event,
      timestamp: new Date().toISOString(),
      category: "authorization_backend_error",
      code: safeErrorCode(error) ?? "AUTHORIZATION_REQUEST_FAILED",
    }),
  );
}

export function internalErrorResponse(): Response {
  return jsonError(500, "Internal server error");
}

export async function requireUser(): Promise<AuthGuardResult> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.getClaims();
    const claims = data?.claims;

    if (!claims || typeof claims.sub !== "string") {
      const authError = error as
        | { name?: unknown; status?: unknown }
        | null;
      const isUnauthenticated =
        !error ||
        authError?.status === 401 ||
        authError?.name === "AuthSessionMissingError" ||
        authError?.name === "AuthInvalidJwtError";

      if (isUnauthenticated) {
        return { ok: false, response: jsonError(401, "Authentication required") };
      }

      logAuthorizationError("auth_claims_verification_failed", error);
      return { ok: false, response: internalErrorResponse() };
    }

    if (error) {
      logAuthorizationError("auth_claims_verification_failed", error);
      return { ok: false, response: internalErrorResponse() };
    }

    return {
      ok: true,
      context: {
        supabase,
        user: {
          id: claims.sub,
          email: typeof claims.email === "string" ? claims.email : null,
        },
      },
    };
  } catch (error) {
    logAuthorizationError("auth_claims_verification_failed", error);
    return { ok: false, response: internalErrorResponse() };
  }
}
