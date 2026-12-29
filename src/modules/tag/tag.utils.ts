const SLUG_SAFE = /[^a-z0-9\u0600-\u06FF]+/gi;

const tehranDayFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Tehran",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export function slugifyTagName(name: string): string {
  const trimmed = name.trim().toLowerCase();
  const slug = trimmed.replace(SLUG_SAFE, "-").replace(/^-+|-+$/g, "");
  return slug || `tag-${Date.now()}`;
}

export function isPublishedTodayInTehran(
  publishedAt: Date | null,
  createdAt: Date,
  now = new Date(),
): boolean {
  const effectiveDate = publishedAt ?? createdAt;
  return (
    effectiveDate.getTime() <= now.getTime() &&
    tehranDayFormatter.format(effectiveDate) === tehranDayFormatter.format(now)
  );
}

export type TagRecord = {
  id: number;
  name: string;
  slug: string;
};
