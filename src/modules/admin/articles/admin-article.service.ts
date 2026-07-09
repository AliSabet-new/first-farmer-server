import { and, asc, count, desc, eq, isNull, like, or } from "drizzle-orm";

import { articles, users } from "@/config";
import { assertFound, createError, createErrorWithMessage, Errors, patchPayload } from "@/common";
import type { DbOrTx } from "@/common/types/db.types";
import { DBService, dbServiceInstance } from "@/core";
import { notificationServiceInstance } from "@modules/notification/notification.service";

import { AdminUtils } from "@modules/admin/admin.utils";
import { ARTICLE_ADMIN_LIST_SELECT } from "@modules/article/article.constants";
import {
  collectArticleImagePaths,
  cleanupDeletedArticleImages,
  cleanupRemovedArticleImages,
  deleteArticleImageFiles,
  isArticleImagePath,
  normalizeArticleImagePath,
  normalizeUploadedArticleImagePath,
} from "@modules/article/article-image.utils";
import { resolveUniqueArticleSlug } from "@modules/article/article.utils";
import { tagServiceInstance } from "@modules/tag";

import type {
  AdminArticleCreateBodyType,
  AdminArticleListQueryType,
  AdminArticleUpdateBodyType,
} from "@modules/admin/articles/admin-article.dto";

const SORT_MAP = {
  createdAt: articles.createdAt,
  id: articles.id,
  publishedAt: articles.publishedAt,
  title: articles.title,
  viewCount: articles.viewCount,
} as const;

export class AdminArticleService {
  constructor(private readonly db: DBService) {}

  async find(query: AdminArticleListQueryType) {
    const { page, limit, sort, order } = query;
    const where = this.buildFilters(query);
    const orderBy = order === "asc" ? asc(SORT_MAP[sort]) : desc(SORT_MAP[sort]);

    const [data, [{ total }]] = await Promise.all([
      this.db.instance
        .select(ARTICLE_ADMIN_LIST_SELECT)
        .from(articles)
        .innerJoin(users, eq(articles.authorUserId, users.id))
        .where(where)
        .orderBy(orderBy)
        .limit(limit)
        .offset(page * limit),
      this.db.instance.select({ total: count() }).from(articles).where(where),
    ]);

    const tagMap = await tagServiceInstance.getTagsForArticles(data.map((row) => row.id));

    return {
      data: data.map((row) => ({
        ...row,
        authorName: [row.authorFirstName, row.authorLastName].filter(Boolean).join(" ") || null,
        tags: tagMap.get(row.id) ?? [],
      })),
      pagination: AdminUtils.buildPagination(page, limit, total),
    };
  }

  async findOne(id: number) {
    const [row] = await this.db.instance
      .select(ARTICLE_ADMIN_LIST_SELECT)
      .from(articles)
      .innerJoin(users, eq(articles.authorUserId, users.id))
      .where(and(eq(articles.id, id), isNull(articles.deletedAt)))
      .limit(1);

    if (!row) throw createError(Errors.NotFound);

    return {
      ...row,
      authorName: [row.authorFirstName, row.authorLastName].filter(Boolean).join(" ") || null,
      tags: (await tagServiceInstance.getTagsForArticles([row.id])).get(row.id) ?? [],
    };
  }

  async create(adminUserId: number, data: AdminArticleCreateBodyType, coverPath?: string) {
    const authorUserId = data.authorUserId ?? adminUserId;
    const normalizedCover = coverPath ? normalizeUploadedArticleImagePath(coverPath) : null;

    const articleId = await this.db.instance.transaction(async (tx) => {
      const slug = await resolveUniqueArticleSlug(tx, data.title, data.slug);
      const publishNow = data.status === "PUBLISHED" && data.approvalStatus === "APPROVED";

      const [inserted] = await tx
        .insert(articles)
        .values({
          authorUserId,
          title: data.title,
          slug,
          excerpt: data.excerpt ?? null,
          body: data.body,
          kind: "ARTICLE",
          blogPriority: data.blogPriority ?? null,
          coverImagePath: normalizedCover,
          status: data.status ?? "DRAFT",
          approvalStatus: data.approvalStatus ?? "PENDING",
          publishedAt: data.publishedAt ?? (publishNow ? new Date() : null),
        })
        .$returningId();

      assertFound(inserted, Errors.Internal);

      await this.syncArticleTags(tx, inserted.id, data);

      return inserted.id;
    });

    return this.findOne(articleId);
  }

  async update(id: number, data: AdminArticleUpdateBodyType, coverPath?: string) {
    const [current] = await this.db.instance
      .select({
        body: articles.body,
        coverImagePath: articles.coverImagePath,
      })
      .from(articles)
      .where(and(eq(articles.id, id), isNull(articles.deletedAt)))
      .limit(1);

    if (!current) throw createError(Errors.NotFound);

    const normalizedCover = coverPath ? normalizeUploadedArticleImagePath(coverPath) : undefined;
    const nextCover = data.clearCover
      ? null
      : normalizedCover !== undefined
        ? normalizedCover
        : current.coverImagePath;
    const nextBody = data.body ?? current.body;

    await this.db.instance.transaction(async (tx) => {
      let slug: string | undefined;
      if (data.slug != null || data.title != null) {
        const [current] = await tx
          .select({ title: articles.title, slug: articles.slug })
          .from(articles)
          .where(eq(articles.id, id))
          .limit(1);

        assertFound(current, Errors.NotFound);
        slug = await resolveUniqueArticleSlug(
          tx,
          data.title ?? current.title,
          data.slug ?? current.slug,
          id,
        );
      }

      const payload = patchPayload({
        title: data.title,
        excerpt: data.excerpt,
        body: data.body,
        blogPriority: data.blogPriority,
        slug,
        coverImagePath: data.clearCover ? null : normalizedCover,
        status: data.status,
        approvalStatus: data.approvalStatus,
        publishedAt: data.publishedAt,
      });

      if (data.approvalStatus === "APPROVED" && payload.publishedAt === undefined) {
        const [current] = await tx
          .select({ publishedAt: articles.publishedAt })
          .from(articles)
          .where(eq(articles.id, id))
          .limit(1);
        if (current && !current.publishedAt) {
          payload.publishedAt = new Date();
        }
      }

      if (Object.keys(payload).length > 0) {
        await tx.update(articles).set(payload).where(eq(articles.id, id));
      }

      await this.syncArticleTags(tx, id, data);

      if (data.approvalStatus === "APPROVED" || data.approvalStatus === "REJECTED") {
        const [owner] = await tx
          .select({ userId: articles.authorUserId, title: articles.title })
          .from(articles)
          .where(eq(articles.id, id))
          .limit(1);

        if (owner && owner.userId !== undefined) {
          void notificationServiceInstance.createForUser(owner.userId, {
            type: data.approvalStatus === "APPROVED" ? "LISTING_APPROVAL" : "SYSTEM",
            title: data.approvalStatus === "APPROVED" ? "مقاله شما تایید شد" : "مقاله شما رد شد",
            message:
              data.approvalStatus === "APPROVED"
                ? `مقاله «${owner.title}» منتشر شد.`
                : `مقاله «${owner.title}» تایید نشد.`,
            actionUrl: `/blog/${id}`,
          });
        }
      }
    });

    await cleanupRemovedArticleImages(
      this.db,
      id,
      collectArticleImagePaths(current.body, current.coverImagePath),
      collectArticleImagePaths(nextBody, nextCover),
    );

    return this.findOne(id);
  }

  async remove(id: number) {
    const [current] = await this.db.instance
      .select({
        body: articles.body,
        coverImagePath: articles.coverImagePath,
      })
      .from(articles)
      .where(and(eq(articles.id, id), isNull(articles.deletedAt)))
      .limit(1);

    if (!current) throw createError(Errors.NotFound);

    const imagePaths = collectArticleImagePaths(current.body, current.coverImagePath);

    await this.db.instance
      .update(articles)
      .set({ deletedAt: new Date(), status: "ARCHIVED" })
      .where(eq(articles.id, id));

    await cleanupDeletedArticleImages(this.db, id, imagePaths);

    return { id, deleted: true };
  }

  async deleteBodyImage(path: string) {
    if (!isArticleImagePath(path)) {
      throw createErrorWithMessage(Errors.BadRequest, "مسیر تصویر معتبر نیست.");
    }

    const normalized = normalizeArticleImagePath(path);
    deleteArticleImageFiles([normalized]);

    return { path: normalized, deleted: true };
  }

  private buildFilters(query: AdminArticleListQueryType) {
    const { search, approvalStatus, status, tag, authorUserId } = query;

    return and(
      isNull(articles.deletedAt),
      approvalStatus ? eq(articles.approvalStatus, approvalStatus) : undefined,
      status ? eq(articles.status, status) : undefined,
      tagServiceInstance.articleTagFilter(tag),
      authorUserId ? eq(articles.authorUserId, authorUserId) : undefined,
      search
        ? or(
            like(articles.title, `%${search}%`),
            like(articles.excerpt, `%${search}%`),
            like(articles.body, `%${search}%`),
          )
        : undefined,
    );
  }

  private async syncArticleTags(
    tx: DbOrTx,
    articleId: number,
    data: { tagIds?: number[]; tagSlugs?: string[] },
  ) {
    if (data.tagIds !== undefined) {
      await tagServiceInstance.replaceArticleTags(tx, articleId, data.tagIds);
      return;
    }

    if (data.tagSlugs) {
      const tagIds = await tagServiceInstance.ensureTagIds(tx, data.tagSlugs);
      await tagServiceInstance.replaceArticleTags(tx, articleId, tagIds);
    }
  }

  private async assertExists(id: number) {
    const [row] = await this.db.instance
      .select({ id: articles.id })
      .from(articles)
      .where(and(eq(articles.id, id), isNull(articles.deletedAt)))
      .limit(1);

    if (!row) throw createError(Errors.NotFound);
  }
}

export const adminArticleService = new AdminArticleService(dbServiceInstance);
