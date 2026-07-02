import { sql, type SQL } from "drizzle-orm";
import type { MySqlColumn } from "drizzle-orm/mysql-core";

const MS_DAY = 24 * 60 * 60 * 1000;

export function shuffleTake<T>(items: T[], limit: number): T[] {
  if (items.length <= limit) return [...items];
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j]!, copy[i]!];
  }
  return copy.slice(0, limit);
}

/** Today + yesterday in Asia/Tehran (matches legacy landing recent filters). */
export function tehranRecentCreatedWhere(createdAtCol: MySqlColumn): SQL {
  const now = new Date();
  const today = formatTehranDate(now);
  const yesterday = formatTehranDate(new Date(now.getTime() - MS_DAY));

  return sql`DATE(CONVERT_TZ(${createdAtCol}, '+00:00', '+03:30')) IN (${today}, ${yesterday})`;
}

function formatTehranDate(date: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Tehran",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}
