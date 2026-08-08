/** Legacy post priority: 1 = special carousel, 2 = today’s hero, 3 = breaking news ticker. */
export const BLOG_PRIORITY = {
  SPECIAL: 1,
  TODAY_SPECIAL: 2,
  BREAKING: 3,
} as const;

export type BlogPriority = (typeof BLOG_PRIORITY)[keyof typeof BLOG_PRIORITY];
