/** Coerce MySQL/MariaDB JSON columns that may arrive as arrays or JSON strings. */
export const parseJsonArray = <T = unknown>(value: unknown): T[] => {
  if (Array.isArray(value)) return value as T[];
  if (value == null || value === "") return [];

  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed) return [];
    try {
      const parsed = JSON.parse(trimmed);
      return Array.isArray(parsed) ? (parsed as T[]) : [];
    } catch {
      return trimmed
        .split(/[،,]/)
        .map((item) => item.trim())
        .filter(Boolean) as T[];
    }
  }

  return [];
};

export const parseStringArray = (value: unknown): string[] =>
  parseJsonArray<unknown>(value)
    .map((item) => (typeof item === "string" ? item.trim() : String(item ?? "").trim()))
    .filter(Boolean);
