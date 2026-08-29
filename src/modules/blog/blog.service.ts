import { and, asc, count, desc, eq, isNotNull, ne, sql } from "drizzle-orm";

import { articles, users } from "@/config";
import { ErrorDefinitions } from "@/common";
import { buildPagePagination } from "@/common/dto/pagination-query.dto";
import { AppError, DBService, dbServiceInstance } from "@/core";

import { ARTICLE_DETAIL_SELECT } from "@modules/article/article.constants";
import { mergeArticleWhere, publishableArticleWhere } from "@modules/article/article-feed.utils";
import { listingSearchWhere } from "@modules/listing/listing-feed.utils";
import { BLOG_PRIORITY } from "@modules/blog/blog.constants";
import { BLOG_LIST_SELECT, estimateArticleReadingTimeMinutes, toBlogListItem } from "@modules/blog/blog.utils";
import { tagServiceInstance } from "@modules/tag";
import type { BlogFeedQuerySchemaType, BlogRecommendedQuerySchemaType } from "@modules/blog/blog.dto";

export class BlogService {
  constructor(private readonly db: DBService) {}

  async listTags() {
    return tagServiceInstance.listContentTags();
  }

  async listPosts(query: BlogFeedQuerySchemaType) {
    const { page, limit, sort, search, tag, excludeId } = query;
    const offset = page * limit;

    const where = mergeArticleWhere(
      publishableArticleWhere(articles),
      listingSearchWhere(articles.title, search),
      tagServiceInstance.articleTagFilter(tag),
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
        .select(BLOG_LIST_SELECT)
        .from(articles)
        .where(where)
        .orderBy(...orderBy)
        .limit(limit)
        .offset(offset),
      this.db.instance.select({ total: count() }).from(articles).where(where),
    ]);

    const tagMap = await tagServiceInstance.getTagsForArticles(rows.map((row) => row.id));

    return {
      data: rows.map((row) =>
        toBlogListItem(row, {
          categoryName: null,
          tags: tagMap.get(row.id) ?? [],
        }),
      ),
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
      .select(BLOG_LIST_SELECT)
      .from(articles)
      .where(where)
      .orderBy(desc(articles.publishedAt), desc(articles.id))
      .limit(1);

    if (!row?.coverImagePath?.trim()) return null;

    const tagMap = await tagServiceInstance.getTagsForArticles([row.id]);

    return toBlogListItem(row, {
      categoryName: null,
      tags: tagMap.get(row.id) ?? [],
    });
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
      .select(BLOG_LIST_SELECT)
      .from(articles)
      .where(where)
      .orderBy(desc(articles.publishedAt), desc(articles.id))
      .limit(limit);

    const tagMap = await tagServiceInstance.getTagsForArticles(rows.map((row) => row.id));

    return rows
      .filter((row) => Boolean(row.coverImagePath?.trim()))
      .map((row) =>
        toBlogListItem(row, {
          categoryName: null,
          tags: tagMap.get(row.id) ?? [],
        }),
      );
  }

  async getPostById(id: number) {
    const [row] = await this.db.instance
      .select({
        ...ARTICLE_DETAIL_SELECT,
        authorFirstName: users.firstName,
        authorLastName: users.lastName,
      })
      .from(articles)
      .innerJoin(users, eq(articles.authorUserId, users.id))
      .where(and(publishableArticleWhere(articles), eq(articles.id, id)))
      .limit(1);

    if (!row) throw new AppError(...ErrorDefinitions.Resource.NotFound);

    void this.incrementViewCount(id);

    const { authorFirstName, authorLastName, ...article } = row;
    const tagMap = await tagServiceInstance.getTagsForArticles([article.id]);

    return {
      ...article,
      categoryName: null,
      authorName: [authorFirstName, authorLastName].filter(Boolean).join(" ") || null,
      tags: tagMap.get(article.id) ?? [],
      readingTimeMinutes: estimateArticleReadingTimeMinutes(article.body, article.excerpt),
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
