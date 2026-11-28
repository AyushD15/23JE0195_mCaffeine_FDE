import type { AppRole } from "@/lib/auth/roles";
import {
  internalErrorResponse,
  logAuthorizationError,
  requireUser,
  type AuthGuardResult,
} from "@/lib/auth/require-user";

export type RoleGuardResult = AuthGuardResult & {
  ok: true;
  roles: AppRole[];
};

export async function requireAnyRole(
  requiredRoles: readonly AppRole[],
): Promise<RoleGuardResult | Extract<AuthGuardResult, { ok: false }>> {
  const auth = await requireUser();
  if (!auth.ok) return auth;

  try {
    const { data, error } = await auth.context.supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", auth.context.user.id);

    if (error) {
      logAuthorizationError("user_role_lookup_failed", error);
      return { ok: false, response: internalErrorResponse() };
    }

    const roles = (data ?? [])
      .map((row) => row.role)
      .filter((role): role is AppRole => role === "CREATOR" || role === "APPROVER");

    if (!roles.some((role) => requiredRoles.includes(role))) {
      return {
        ok: false,
        response: Response.json(
          { error: "Insufficient permissions" },
          { status: 403, headers: { "Cache-Control": "no-store" } },
        ),
      };
    }

    return { ...auth, roles };
  } catch (error) {
    logAuthorizationError("user_role_lookup_failed", error);
    return { ok: false, response: internalErrorResponse() };
  }
}
