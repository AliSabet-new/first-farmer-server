/** Legacy post priority: 1 = special carousel, 2 = today’s hero. */
export const BLOG_PRIORITY = {
  SPECIAL: 1,
  TODAY_SPECIAL: 2,
} as const;

export type BlogPriority = (typeof BLOG_PRIORITY)[keyof typeof BLOG_PRIORITY];
