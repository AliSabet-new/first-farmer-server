import { articles, categories, users } from "@/config";

export const ARTICLE_LIST_SELECT = {
  id: articles.id,
  title: articles.title,
  slug: articles.slug,
  excerpt: articles.excerpt,
  coverImagePath: articles.coverImagePath,
  categoryId: articles.categoryId,
  kind: articles.kind,
  publishedAt: articles.publishedAt,
  viewCount: articles.viewCount,
  createdAt: articles.createdAt,
};

export const ARTICLE_DETAIL_SELECT = {
  ...ARTICLE_LIST_SELECT,
  authorUserId: articles.authorUserId,
  body: articles.body,
  status: articles.status,
  approvalStatus: articles.approvalStatus,
  updatedAt: articles.updatedAt,
};

export const ARTICLE_ADMIN_LIST_SELECT = {
  ...ARTICLE_DETAIL_SELECT,
  authorFirstName: users.firstName,
  authorLastName: users.lastName,
  authorPhone: users.phone,
  categoryName: categories.name,
};
