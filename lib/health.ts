import "server-only";

import { checkDatabaseConnection, describeDatabaseFailure } from "@/lib/db";

export async function getHealthResponse(): Promise<Response> {
  try {
    await checkDatabaseConnection();

    return Response.json(
      { status: "ok", database: "reachable" },
      { status: 200, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error(
      JSON.stringify({
        level: "error",
        event: "database_health_check_failed",
        timestamp: new Date().toISOString(),
        ...describeDatabaseFailure(error),
      }),
    );

    return Response.json(
      { status: "error", database: "unavailable" },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}