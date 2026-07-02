/** Keep fields sent in a PATCH body. undefined = skip, null = clear nullable column. */
export function patchPayload<T extends Record<string, unknown>>(obj: T): Partial<T> {
  return Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== undefined)) as Partial<T>;
}

/** Map optional numeric body fields to MySQL decimal strings. */
export function toDecimalString(value: number | null | undefined): string | null | undefined {
  if (value === undefined) return undefined;
  if (value === null) return null;
  return String(value);
}
