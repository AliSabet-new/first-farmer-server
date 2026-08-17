/** Blog display type / placement: 1–2 featured, 3+ badge types. */
export const BLOG_PRIORITY = {
  SPECIAL: 1,
  TODAY_SPECIAL: 2,
  BREAKING: 3,
  WARNING: 4,
  IMPORTANT: 5,
  NOTICE: 6,
} as const;

export type BlogPriority = (typeof BLOG_PRIORITY)[keyof typeof BLOG_PRIORITY];

export const BLOG_PRIORITY_VALUES = [
  BLOG_PRIORITY.SPECIAL,
  BLOG_PRIORITY.TODAY_SPECIAL,
  BLOG_PRIORITY.BREAKING,
  BLOG_PRIORITY.WARNING,
  BLOG_PRIORITY.IMPORTANT,
  BLOG_PRIORITY.NOTICE,
] as const;

export const BLOG_PRIORITY_LABELS: Record<BlogPriority, string> = {
  [BLOG_PRIORITY.SPECIAL]: "ویژه",
  [BLOG_PRIORITY.TODAY_SPECIAL]: "ویژه امروز",
  [BLOG_PRIORITY.BREAKING]: "فوری",
  [BLOG_PRIORITY.WARNING]: "هشدار",
  [BLOG_PRIORITY.IMPORTANT]: "مهم",
  [BLOG_PRIORITY.NOTICE]: "اطلاعیه",
};

export const blogPriorityLabel = (value: unknown): string | null => {
  const num = typeof value === "string" ? Number(value) : value;
  if (typeof num !== "number" || !Number.isFinite(num)) return null;
  return BLOG_PRIORITY_LABELS[num as BlogPriority] ?? null;
};
