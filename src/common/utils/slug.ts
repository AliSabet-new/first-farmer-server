import { randomBytes } from "crypto";

function toAsciiSlug(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 150);
}

function randomSuffix(length = 4): string {
  const bytes = randomBytes(length);
  let result = "";
  for (const byte of bytes) {
    const val = byte % 36;
    result += val < 10 ? val.toString() : String.fromCharCode(87 + val);
  }
  return result;
}

/**
 * Generate a prefixed slug: `{prefix}-{ascii_name}` or `{prefix}-{random}` for non-latin names.
 *
 * Examples:
 *   slugify("نارنگی", "mmp")  → "mmp-a3k9"
 *   slugify("orange", "mmp")  → "mmp-orange"
 *   slugify("غرفه سینا", "mmv") → "mmv-r7b2"
 */
export function slugify(name: string, prefix: string): string {
  const ascii = toAsciiSlug(name);
  return ascii ? `${prefix}-${ascii}` : `${prefix}-${randomSuffix()}`;
}
