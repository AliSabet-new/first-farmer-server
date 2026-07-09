const SLUG_SAFE = /[^a-z0-9\u0600-\u06FF]+/gi;

export function slugifyTagName(name: string): string {
  const trimmed = name.trim().toLowerCase();
  const slug = trimmed.replace(SLUG_SAFE, "-").replace(/^-+|-+$/g, "");
  return slug || `tag-${Date.now()}`;
}

export type TagRecord = {
  id: number;
  name: string;
  slug: string;
};
