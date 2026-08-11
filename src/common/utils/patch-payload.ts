/** Keep fields sent in a PATCH body. undefined = skip, null = clear nullable column. */
export function patchPayload<T extends Record<string, unknown>>(obj: T): Partial<T> {
  return Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== undefined)) as Partial<T>;
}

/** Map optional numeric body fields to MySQL decimal strings. */
export function toDecimalString(
  value: number | null | undefined,
  fractionDigits?: number,
): string | null | undefined {
  if (value === undefined) return undefined;
  if (value === null) return null;
  if (fractionDigits == null) return String(value);

  const factor = 10 ** fractionDigits;
  const rounded = Math.round(value * factor) / factor;
  const fixed = rounded.toFixed(fractionDigits);
  return fixed.replace(/(\.\d*?)0+$/, "$1").replace(/\.$/, "");
}
