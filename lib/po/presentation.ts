import { formatINR, parseMoneyToPaise } from "./money.ts";

export function displayINR(value: unknown): string {
  if (typeof value !== "string" && typeof value !== "number") return "—";
  try {
    return formatINR(parseMoneyToPaise(String(value)));
  } catch {
    return "—";
  }
}

export function displayPODate(value: string | null): string {
  if (!value) return "—";
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  return match ? `${match[3]}-${match[2]}-${match[1]}` : "—";
}

export function displayTimestamp(value: string | null): string {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleDateString("en-IN", {
    day: "2-digit", month: "2-digit", year: "numeric",
  });
}
