import "server-only";

import { Pool } from "pg";

const POOL_MAX_CONNECTIONS = 1;
const CONNECTION_TIMEOUT_MS = 5_000;
const IDLE_TIMEOUT_MS = 10_000;

const globalForDatabase = globalThis as typeof globalThis & {
  pepBrandsPostgresPool?: Pool;
};

type DatabaseFailure = {
  code: string;
  category: string;
  recommendedAction?: string;
};

function errorCodeOf(error: unknown): string | undefined {
  if (typeof error === "object" && error !== null && "code" in error) {
    const code = error.code;
    if (typeof code === "string" && /^[A-Z0-9_]+$/.test(code)) {
      return code;
    }
  }

  return undefined;
}

export function describeDatabaseFailure(error: unknown): DatabaseFailure {
  const code = errorCodeOf(error);

  if (error instanceof Error && error.message === "DATABASE_URL_NOT_CONFIGURED") {
    return { code: error.message, category: "configuration" };
  }
  if (error instanceof Error && error.message === "DATABASE_URL_INVALID") {
    return { code: error.message, category: "configuration" };
  }
  if (error instanceof Error && error.message === "DATABASE_SSL_CA_INVALID") {
    return { code: error.message, category: "tls_configuration" };
  }

  if (
    code === "SELF_SIGNED_CERT_IN_CHAIN" ||
    code === "DEPTH_ZERO_SELF_SIGNED_CERT" ||
    code === "UNABLE_TO_VERIFY_LEAF_SIGNATURE" ||
    code === "CERT_UNTRUSTED" ||
    code === "CERT_HAS_EXPIRED" ||
    code === "ERR_TLS_CERT_ALTNAME_INVALID" ||
    code?.startsWith("ERR_TLS_")
  ) {
    return {
      code: code ?? "TLS_CERTIFICATE_INVALID",
      category: "tls_certificate_validation",
      ...(process.env.DATABASE_SSL_CA?.trim()
        ? { recommendedAction: "verify_supabase_database_root_certificate" }
        : { recommendedAction: "configure_DATABASE_SSL_CA_from_supabase_database_settings" }),
    };
  }

  if (code === "28P01" || code === "28000" || code?.startsWith("28")) {
    return { code: code ?? "28XXX", category: "database_authentication" };
  }
  if (code === "3D000") {
    return { code, category: "database_name" };
  }
  if (code === "53300") {
    return { code, category: "connection_capacity" };
  }
  if (code === "57014") {
    return { code, category: "query_timeout" };
  }
  if (
    code?.startsWith("08") ||
    ["ECONNREFUSED", "ECONNRESET", "ETIMEDOUT", "ENOTFOUND", "EHOSTUNREACH", "EAI_AGAIN"].includes(code ?? "")
  ) {
    return { code: code ?? "08XXX", category: "network_or_connection" };
  }

  return { code: code ?? "DATABASE_QUERY_FAILED", category: "database_query" };
}

function createPool(): Pool {
  const configuredUrl = process.env.DATABASE_URL?.trim();

  if (!configuredUrl) {
    throw new Error("DATABASE_URL_NOT_CONFIGURED");
  }

  let connectionUrl: URL;
  try {
    connectionUrl = new URL(configuredUrl);
  } catch {
    throw new Error("DATABASE_URL_INVALID");
  }

  if (connectionUrl.protocol !== "postgres:" && connectionUrl.protocol !== "postgresql:") {
    throw new Error("DATABASE_URL_INVALID");
  }

  const caCertificate = process.env.DATABASE_SSL_CA?.trim();
  if (
    caCertificate &&
    (!caCertificate.startsWith("-----BEGIN CERTIFICATE-----") ||
      !caCertificate.includes("-----END CERTIFICATE-----"))
  ) {
    throw new Error("DATABASE_SSL_CA_INVALID");
  }

  // Connection-string SSL settings replace node-postgres's TLS options. Remove
  // them and explicitly provide certificate verification plus the Supabase CA.
  for (const parameter of ["sslmode", "sslrootcert", "sslcert", "sslkey"]) {
    connectionUrl.searchParams.delete(parameter);
  }

  const pool = new Pool({
    connectionString: connectionUrl.toString(),
    ssl: {
      rejectUnauthorized: true,
      ...(caCertificate ? { ca: caCertificate } : {}),
    },
    max: POOL_MAX_CONNECTIONS,
    connectionTimeoutMillis: CONNECTION_TIMEOUT_MS,
    idleTimeoutMillis: IDLE_TIMEOUT_MS,
    statement_timeout: CONNECTION_TIMEOUT_MS,
  });

  pool.on("error", (error) => {
    console.error(
      JSON.stringify({
        level: "error",
        event: "postgres_pool_idle_client_error",
        timestamp: new Date().toISOString(),
        ...describeDatabaseFailure(error),
      }),
    );
  });

  return pool;
}

export function getDatabasePool(): Pool {
  if (!globalForDatabase.pepBrandsPostgresPool) {
    globalForDatabase.pepBrandsPostgresPool = createPool();
  }

  return globalForDatabase.pepBrandsPostgresPool;
}

export async function checkDatabaseConnection(): Promise<void> {
  await getDatabasePool().query("select 1");
}