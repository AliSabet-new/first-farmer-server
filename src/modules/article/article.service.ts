import { and, asc, count, desc, eq, inArray, isNotNull, isNull, sql } from "drizzle-orm";

import { articles, users } from "@/config";
import { assertFound, ErrorDefinitions, patchPayload } from "@/common";
import { buildPagePagination } from "@/common/dto/pagination-query.dto";
import type { DbOrTx } from "@/common/types/db.types";
import { AppError, DBService, dbServiceInstance } from "@/core";

import { listingSearchWhere, publishedWithinWhere } from "@modules/listing/listing-feed.utils";
import { ARTICLE_DETAIL_SELECT, ARTICLE_LIST_SELECT } from "@modules/article/article.constants";
import {
  cleanupDeletedArticleImages,
  collectArticleImagePaths,
  normalizeUploadedArticleImagePath,
} from "@modules/article/article-image.utils";
import { mergeArticleWhere, publishableArticleWhere } from "@modules/article/article-feed.utils";
import { resolveUniqueArticleSlug } from "@modules/article/article.utils";
import { BLOG_PRIORITY, blogPriorityLabel } from "@modules/blog/blog.constants";
import { tagServiceInstance } from "@modules/tag";
import type {
  ArticleFeedQuerySchemaType,
  ArticleMineQuerySchemaType,
  CreateArticleSchemaType,
  UpdateArticleSchemaType,
} from "@modules/article/article.dto";

export class ArticleService {
  constructor(private readonly db: DBService) {}

  async listFeed(query: ArticleFeedQuerySchemaType) {
    const { page, limit, sort, search, tag, publishedWithin, ids } = query;
    const offset = page * limit;

    const where = mergeArticleWhere(
      publishableArticleWhere(articles),
      listingSearchWhere(articles.title, search),
      tagServiceInstance.articleTagFilter(tag),
      publishedWithinWhere(articles.publishedAt, publishedWithin),
      ids ? inArray(articles.id, ids) : undefined,
    );

    const orderBy =
      sort === "oldest" ? [asc(articles.publishedAt), asc(articles.id)] : [desc(articles.publishedAt), desc(articles.id)];

    const [rows, [{ total }]] = await Promise.all([
      this.db.instance
        .select(ARTICLE_LIST_SELECT)
        .from(articles)
        .where(where)
        .orderBy(...orderBy)
        .limit(ids ? Math.max(limit, ids.length) : limit)
        .offset(ids ? 0 : offset),
      this.db.instance.select({ total: count() }).from(articles).where(where),
    ]);

    const tagMap = await tagServiceInstance.getTagsForArticles(rows.map((row) => row.id));

    return {
      data: rows.map((row) => ({
        ...row,
        tags: tagMap.get(row.id) ?? [],
      })),
      pagination: buildPagePagination(page, limit, total),
    };
  }

  async listRecentForLanding(limit = 8) {
    const where = mergeArticleWhere(
      publishableArticleWhere(articles),
      isNotNull(articles.coverImagePath),
      isNotNull(articles.blogPriority),
    );

    const rows = await this.db.instance
      .select({
        id: articles.id,
        title: articles.title,
        blogPriority: articles.blogPriority,
      })
      .from(articles)
      .where(where)
      .orderBy(desc(articles.publishedAt), desc(articles.id))
      .limit(limit);

    return rows
      .filter((row) => Boolean(row.title?.trim()))
      .map((row) => ({
        id: row.id,
        title: row.title,
        blogPriority: row.blogPriority,
        type: blogPriorityLabel(row.blogPriority),
      }));
  }

  async listBreakingNews(limit = 8) {
    const where = mergeArticleWhere(
      publishableArticleWhere(articles),
      eq(articles.blogPriority, BLOG_PRIORITY.BREAKING),
    );

    const rows = await this.db.instance
      .select(ARTICLE_LIST_SELECT)
      .from(articles)
      .where(where)
      .orderBy(desc(articles.publishedAt), desc(articles.id))
      .limit(limit);

    const tagMap = await tagServiceInstance.getTagsForArticles(rows.map((row) => row.id));

    return rows
      .filter((row) => Boolean(row.title?.trim()))
      .map((row) => ({
        ...row,
        tags: tagMap.get(row.id) ?? [],
      }));
  }

  async getPublicById(id: number) {
    const row = await this.findPublishedRow(eq(articles.id, id));
    void this.incrementViewCount(id);
    return row;
  }

  async getPublicBySlug(slug: string) {
    const row = await this.findPublishedRow(eq(articles.slug, slug));
    void this.incrementViewCount(row.id);
    return row;
  }

  async listMine(userId: number, query: ArticleMineQuerySchemaType) {
    const { page, limit, approvalStatus, status } = query;
    const offset = page * limit;

    const where = and(
      eq(articles.authorUserId, userId),
      isNull(articles.deletedAt),
      approvalStatus ? eq(articles.approvalStatus, approvalStatus) : undefined,
      status ? eq(articles.status, status) : undefined,
    );

    const [rows, [{ total }]] = await Promise.all([
      this.db.instance
        .select(ARTICLE_DETAIL_SELECT)
        .from(articles)
        .where(where)
        .orderBy(desc(articles.createdAt))
        .limit(limit)
        .offset(offset),
      this.db.instance.select({ total: count() }).from(articles).where(where),
    ]);

    return {
      data: rows,
      pagination: buildPagePagination(page, limit, total),
    };
  }

  async getMine(userId: number, id: number) {
    const row = await this.findOwnedRow(id, userId);
    return this.packDetail(row);
  }

  async create(userId: number, data: CreateArticleSchemaType, coverPath?: string) {
    return this.db.instance.transaction(async (tx) => {
      const slug = await resolveUniqueArticleSlug(tx, data.title, data.slug);

      const [inserted] = await tx
        .insert(articles)
        .values({
          authorUserId: userId,
          title: data.title,
          slug,
          excerpt: data.excerpt,
          body: data.body,
          kind: "ARTICLE",
          coverImagePath: coverPath ? normalizeUploadedArticleImagePath(coverPath) : null,
          status: "DRAFT",
          approvalStatus: "PENDING",
        })
        .$returningId();

      assertFound(inserted, ErrorDefinitions.Http.Internal);

      if (data.tagSlugs?.length) {
        const tagIds = await tagServiceInstance.ensureTagIds(tx, data.tagSlugs);
        await tagServiceInstance.replaceArticleTags(tx, inserted.id, tagIds);
      }
      const row = await this.findRowById(tx, inserted.id);
      assertFound(row);
      return this.packDetail(row);
    });
  }

  async update(userId: number, id: number, data: UpdateArticleSchemaType, coverPath?: string) {
    return this.db.instance.transaction(async (tx) => {
      await this.findOwnedRow(id, userId, tx);

      let slug: string | undefined;
      if (data.slug != null || data.title != null) {
        const [current] = await tx
          .select({ title: articles.title, slug: articles.slug })
          .from(articles)
          .where(eq(articles.id, id))
          .limit(1);

        assertFound(current);
        slug = await resolveUniqueArticleSlug(tx, data.title ?? current.title, data.slug ?? current.slug, id);
      }

      const payload = patchPayload({
        title: data.title,
        excerpt: data.excerpt,
        body: data.body,
        slug,
        coverImagePath: coverPath ? normalizeUploadedArticleImagePath(coverPath) : undefined,
        status: "DRAFT" as const,
        approvalStatus: "PENDING" as const,
      });

      if (Object.keys(payload).length > 0) {
        await tx.update(articles).set(payload).where(eq(articles.id, id));
      }

      if (data.tagSlugs) {
        const tagIds = await tagServiceInstance.ensureTagIds(tx, data.tagSlugs);
        await tagServiceInstance.replaceArticleTags(tx, id, tagIds);
      }

      const row = await this.findRowById(tx, id);
      assertFound(row);
      return this.packDetail(row);
    });
  }

  async remove(userId: number, id: number) {
    const [current] = await this.db.instance
      .select({
        body: articles.body,
        coverImagePath: articles.coverImagePath,
      })
      .from(articles)
      .where(and(eq(articles.id, id), eq(articles.authorUserId, userId), isNull(articles.deletedAt)))
      .limit(1);

    if (!current) throw new AppError(...ErrorDefinitions.Resource.NotFound);

    const imagePaths = collectArticleImagePaths(current.body, current.coverImagePath);

    await this.db.instance
      .update(articles)
      .set({ deletedAt: new Date(), status: "ARCHIVED" })
      .where(and(eq(articles.id, id), eq(articles.authorUserId, userId), isNull(articles.deletedAt)));

    await cleanupDeletedArticleImages(this.db, id, imagePaths);

    return { id, deleted: true };
  }

  private async findPublishedRow(extraWhere: ReturnType<typeof and>) {
    const [row] = await this.db.instance
      .select({
        ...ARTICLE_DETAIL_SELECT,
        authorFirstName: users.firstName,
        authorLastName: users.lastName,
      })
      .from(articles)
      .innerJoin(users, eq(articles.authorUserId, users.id))
      .where(and(publishableArticleWhere(articles), extraWhere))
      .limit(1);

    if (!row) throw new AppError(...ErrorDefinitions.Resource.NotFound);

    const { authorFirstName, authorLastName, ...article } = row;
    const tagMap = await tagServiceInstance.getTagsForArticles([article.id]);

    return {
      ...article,
      authorName: [authorFirstName, authorLastName].filter(Boolean).join(" ") || null,
      tags: tagMap.get(article.id) ?? [],
    };
  }

  private async incrementViewCount(id: number) {
    await this.db.instance
      .update(articles)
      .set({ viewCount: sql`${articles.viewCount} + 1` })
      .where(eq(articles.id, id));
  }

  private async findOwnedRow(id: number, userId: number, tx: DbOrTx = this.db.instance) {
    const [row] = await tx
      .select(ARTICLE_DETAIL_SELECT)
      .from(articles)
      .where(and(eq(articles.id, id), eq(articles.authorUserId, userId), isNull(articles.deletedAt)))
      .limit(1);

    if (!row) throw new AppError(...ErrorDefinitions.Resource.NotFound);
    return row;
  }

  private async findRowById(tx: DbOrTx, id: number) {
    const [row] = await tx
      .select(ARTICLE_DETAIL_SELECT)
      .from(articles)
      .where(and(eq(articles.id, id), isNull(articles.deletedAt)))
      .limit(1);

    return row;
  }

  private async packDetail(row: NonNullable<Awaited<ReturnType<typeof this.findRowById>>>) {
    const tagMap = await tagServiceInstance.getTagsForArticles([row.id]);
    return { ...row, tags: tagMap.get(row.id) ?? [] };
  }
}

export const articleServiceInstance = new ArticleService(dbServiceInstance);
