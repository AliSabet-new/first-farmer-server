import { and, asc, count, desc, eq, isNotNull, isNull, ne, sql } from "drizzle-orm";

import { articles, categories, users } from "@/config";
import { ErrorDefinitions } from "@/common";
import { buildPagePagination } from "@/common/dto/pagination-query.dto";
import { AppError, DBService, dbServiceInstance } from "@/core";

import { ARTICLE_DETAIL_SELECT, ARTICLE_LIST_SELECT } from "@modules/article/article.constants";
import { mergeArticleWhere, publishableArticleWhere } from "@modules/article/article-feed.utils";
import { listingSearchWhere } from "@modules/listing/listing-feed.utils";
import { CATEGORY_LIST_SELECT } from "@modules/category/category.constants";
import { BLOG_PRIORITY } from "@modules/blog/blog.constants";
import type { BlogFeedQuerySchemaType, BlogRecommendedQuerySchemaType } from "@modules/blog/blog.dto";

const BLOG_DOMAIN = "BLOG" as const;

const blogCategoryWhere = and(
  eq(categories.domain, BLOG_DOMAIN),
  eq(categories.status, "ACTIVE"),
  isNull(categories.deletedAt),
);

export class BlogService {
  constructor(private readonly db: DBService) {}

  async listCategories() {
    return this.db.instance
      .select(CATEGORY_LIST_SELECT)
      .from(categories)
      .where(blogCategoryWhere)
      .orderBy(asc(categories.sortOrder), asc(categories.name));
  }

  async listPosts(query: BlogFeedQuerySchemaType) {
    const { page, limit, sort, search, categoryId, excludeId } = query;
    const offset = page * limit;

    const where = mergeArticleWhere(
      publishableArticleWhere(articles),
      listingSearchWhere(articles.title, search),
      categoryId ? eq(articles.categoryId, categoryId) : undefined,
      excludeId ? ne(articles.id, excludeId) : undefined,
    );

    const orderBy =
      sort === "oldest"
        ? [asc(articles.publishedAt), asc(articles.id)]
        : sort === "popular"
          ? [desc(articles.viewCount), desc(articles.publishedAt)]
          : [desc(articles.publishedAt), desc(articles.id)];

    const [rows, [{ total }]] = await Promise.all([
      this.db.instance
        .select({
          ...ARTICLE_LIST_SELECT,
          categoryName: categories.name,
        })
        .from(articles)
        .innerJoin(categories, and(eq(articles.categoryId, categories.id), blogCategoryWhere))
        .where(where)
        .orderBy(...orderBy)
        .limit(limit)
        .offset(offset),
      this.db.instance
        .select({ total: count() })
        .from(articles)
        .innerJoin(categories, and(eq(articles.categoryId, categories.id), blogCategoryWhere))
        .where(where),
    ]);

    return {
      data: rows,
      pagination: buildPagePagination(page, limit, total),
    };
  }

  async getSpotlight() {
    const where = mergeArticleWhere(
      publishableArticleWhere(articles),
      isNotNull(articles.coverImagePath),
      eq(articles.blogPriority, BLOG_PRIORITY.TODAY_SPECIAL),
    );

    const [row] = await this.db.instance
      .select({
        ...ARTICLE_LIST_SELECT,
        categoryName: categories.name,
      })
      .from(articles)
      .innerJoin(categories, and(eq(articles.categoryId, categories.id), blogCategoryWhere))
      .where(where)
      .orderBy(desc(articles.publishedAt), desc(articles.id))
      .limit(1);

    if (!row?.coverImagePath?.trim()) return null;

    return row;
  }

  async listRecommended(query: BlogRecommendedQuerySchemaType) {
    const { limit, excludeId } = query;

    const where = mergeArticleWhere(
      publishableArticleWhere(articles),
      isNotNull(articles.coverImagePath),
      eq(articles.blogPriority, BLOG_PRIORITY.SPECIAL),
      excludeId ? ne(articles.id, excludeId) : undefined,
    );

    const rows = await this.db.instance
      .select({
        ...ARTICLE_LIST_SELECT,
        categoryName: categories.name,
      })
      .from(articles)
      .innerJoin(categories, and(eq(articles.categoryId, categories.id), blogCategoryWhere))
      .where(where)
      .orderBy(desc(articles.publishedAt), desc(articles.id))
      .limit(limit);

    return rows.filter((row) => Boolean(row.coverImagePath?.trim()));
  }

  async getPostById(id: number) {
    const [row] = await this.db.instance
      .select({
        ...ARTICLE_DETAIL_SELECT,
        categoryName: categories.name,
        authorFirstName: users.firstName,
        authorLastName: users.lastName,
      })
      .from(articles)
      .innerJoin(categories, and(eq(articles.categoryId, categories.id), blogCategoryWhere))
      .innerJoin(users, eq(articles.authorUserId, users.id))
      .where(and(publishableArticleWhere(articles), eq(articles.id, id)))
      .limit(1);

    if (!row) throw new AppError(...ErrorDefinitions.Resource.NotFound);

    void this.incrementViewCount(id);

    const { authorFirstName, authorLastName, categoryName, ...article } = row;

    return {
      ...article,
      categoryName: categoryName ?? null,
      authorName: [authorFirstName, authorLastName].filter(Boolean).join(" ") || null,
    };
  }

  private async incrementViewCount(id: number) {
    await this.db.instance
      .update(articles)
      .set({ viewCount: sql`${articles.viewCount} + 1` })
      .where(eq(articles.id, id));
  }
}

export const blogServiceInstance = new BlogService(dbServiceInstance);
