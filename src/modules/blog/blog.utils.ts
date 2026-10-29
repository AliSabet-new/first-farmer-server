import { articles } from "@/config";

import { ARTICLE_LIST_SELECT } from "@modules/article/article.constants";

/** Same WPM as the client blog detail page (~180 words/min). */
const WORDS_PER_MINUTE = 180;

const stripHtml = (value: string) =>
  value
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, " ")
    .trim();

export const estimateArticleReadingTimeMinutes = (
  body: string | null | undefined,
  excerpt?: string | null,
) => {
  const source = body?.trim() || excerpt?.trim() || "";
  if (!source) return 1;
  const plain = /<\/?[a-z][\s\S]*>/i.test(source) ? stripHtml(source) : source;
  if (!plain) return 1;
  const words = plain.split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(words / WORDS_PER_MINUTE));
};

export const BLOG_LIST_SELECT = {
  ...ARTICLE_LIST_SELECT,
  body: articles.body,
};

type BlogListRow = {
  id: number;
  title: string;
  slug: string;
  excerpt: string | null;
  coverImagePath: string | null;
  audioPath?: string | null;
  videoPublicId?: string | null;
  durationSeconds?: number | null;
  episodeNumber?: number | null;
  podcastGroupId?: number | null;
  hostName?: string | null;
  guestName?: string | null;
  guestTitle?: string | null;
  kind: string;
  blogPriority: number | null;
  publishedAt: Date | string | null;
  viewCount: number;
  createdAt: Date | string;
  body?: string | null;
};

export const toBlogListItem = <T extends BlogListRow>(
  row: T,
  extras: { categoryName: string | null; tags: { id: number; name: string; slug: string }[] },
) => {
  const { body, ...rest } = row;
  return {
    ...rest,
    ...extras,
    readingTimeMinutes: estimateArticleReadingTimeMinutes(body, row.excerpt),
  };
};
