/** Exact money and quantity arithmetic. Public inputs are decimal strings; JS numbers are rejected. */

const CURRENCY_PREFIX = /^(?:₹|INR\s*|Rs\.?\s*)/i;
const WESTERN_GROUPING = /^\d{1,3}(?:,\d{3})+$/;
const INDIAN_GROUPING = /^\d{1,2}(?:,\d{2})*,\d{3}$/;
const MAX_MONEY_PAISE = BigInt("99999999999999"); // NUMERIC(14,2)
const MAX_QUANTITY_THOUSANDTHS = BigInt("999999999999"); // NUMERIC(12,3)

function parseGroupedInteger(value: string): bigint {
  if (!value.includes(",")) {
    if (!/^\d+$/.test(value)) throw new TypeError("Invalid numeric string");
    return BigInt(value);
  }

  if (!WESTERN_GROUPING.test(value) && !INDIAN_GROUPING.test(value)) {
    throw new TypeError("Invalid comma grouping");
  }
  return BigInt(value.replaceAll(",", ""));
}

/** Parse rupee text into paise without using floating-point arithmetic. */
export function parseMoneyToPaise(input: string): bigint {
  if (typeof input !== "string") throw new TypeError("Money must be a decimal string");
  let value = input.trim();
  if (!value) throw new TypeError("Money is required");

  let sign = BigInt(1);
  if (value.startsWith("-") || value.startsWith("+")) {
    if (value[0] === "-") sign = -BigInt(1);
    value = value.slice(1).trimStart();
  }
  value = value.replace(CURRENCY_PREFIX, "").trim();

  const match = /^(\d[\d,]*)(?:\.(\d{1,2}))?$/.exec(value);
  if (!match) throw new TypeError("Invalid money format or precision");

  const rupees = parseGroupedInteger(match[1]);
  const paisePart = BigInt((match[2] ?? "").padEnd(2, "0") || "0");
  const paise = rupees * BigInt(100) + paisePart;
  if (paise > MAX_MONEY_PAISE) throw new RangeError("Money exceeds NUMERIC(14,2)");
  return sign * paise;
}

/** Parse a quantity into thousandths, matching NUMERIC(12,3) in the schema. */
export function parseQuantityToThousandths(input: string): bigint {
  if (typeof input !== "string") throw new TypeError("Quantity must be a decimal string");
  const value = input.trim();
  const match = /^([+-]?)(\d[\d,]*)(?:\.(\d{1,3}))?$/.exec(value);
  if (!match) throw new TypeError("Invalid quantity format or precision");

  const whole = parseGroupedInteger(match[2]);
  const fraction = BigInt((match[3] ?? "").padEnd(3, "0") || "0");
  const result = whole * BigInt(1000) + fraction;
  if (result > MAX_QUANTITY_THOUSANDTHS) throw new RangeError("Quantity exceeds NUMERIC(12,3)");
  return match[1] === "-" ? -result : result;
}

/** Multiply quantity by unit price; sub-paise results round half up to a paise. */
export function calculateLineTotalPaise(
  quantityThousandths: bigint,
  unitPricePaise: bigint,
): bigint {
  if (quantityThousandths <= BigInt(0)) throw new RangeError("Quantity must be positive");
  if (unitPricePaise <= BigInt(0)) throw new RangeError("Unit price must be positive");
  return (quantityThousandths * unitPricePaise + BigInt(500)) / BigInt(1000);
}

/** Format paise with the Indian digit grouping convention, without Number conversion. */
export function formatINR(paise: bigint): string {
  const negative = paise < BigInt(0);
  const absolute = negative ? -paise : paise;
  const rupees = (absolute / BigInt(100)).toString();
  const lastThree = rupees.slice(-3);
  const preceding = rupees.slice(0, -3);
  const grouped = preceding
    ? `${preceding.replace(/\B(?=(\d{2})+(?!\d))/g, ",")},${lastThree}`
    : lastThree;
  const cents = (absolute % BigInt(100)).toString().padStart(2, "0");
  return `${negative ? "-" : ""}₹${grouped}.${cents}`;
}
