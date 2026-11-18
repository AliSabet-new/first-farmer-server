import { and, asc, count, desc, eq, inArray, isNull, like, or } from "drizzle-orm";

import { persianContainsWhere } from "@/common/utils/persian-search.utils";
import { articles, podcastGroups, users } from "@/config";
import { assertFound, createError, createErrorWithMessage, Errors, patchPayload } from "@/common";
import type { DbOrTx } from "@/common/types/db.types";
import { DBService, dbServiceInstance } from "@/core";

import { AdminUtils } from "@modules/admin/admin.utils";
import { ARTICLE_ADMIN_LIST_SELECT } from "@modules/article/article.constants";
import {
  collectArticleImagePaths,
  cleanupDeletedArticleImages,
  cleanupRemovedArticleImages,
  deleteArticleImageFiles,
  isArticleImagePath,
  isArticleImageReferenced,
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

    const linkedIds = [row.previousEpisodeId, row.nextEpisodeId].filter(
      (value): value is number => typeof value === "number" && value > 0,
    );
    const linkedRows =
      linkedIds.length > 0
        ? await this.db.instance
            .select({
              id: articles.id,
              title: articles.title,
              episodeNumber: articles.episodeNumber,
              coverImagePath: articles.coverImagePath,
            })
            .from(articles)
            .where(and(isNull(articles.deletedAt), inArray(articles.id, linkedIds)))
        : [];
    const linkedById = new Map(linkedRows.map((item) => [item.id, item]));

    let podcastGroup: {
      id: number;
      title: string;
      slug: string;
    } | null = null;
    if (row.podcastGroupId) {
      const [group] = await this.db.instance
        .select({
          id: podcastGroups.id,
          title: podcastGroups.title,
          slug: podcastGroups.slug,
        })
        .from(podcastGroups)
        .where(and(eq(podcastGroups.id, row.podcastGroupId), isNull(podcastGroups.deletedAt)))
        .limit(1);
      podcastGroup = group ?? null;
    }

    return {
      ...row,
      authorName: [row.authorFirstName, row.authorLastName].filter(Boolean).join(" ") || null,
      tags: (await tagServiceInstance.getTagsForArticles([row.id])).get(row.id) ?? [],
      previousEpisode: row.previousEpisodeId ? linkedById.get(row.previousEpisodeId) ?? null : null,
      nextEpisode: row.nextEpisodeId ? linkedById.get(row.nextEpisodeId) ?? null : null,
      podcastGroup,
    };
  }

  async create(adminUserId: number, data: AdminArticleCreateBodyType, coverPath?: string) {
    const authorUserId = data.authorUserId ?? adminUserId;
    const normalizedCover = coverPath ? normalizeUploadedArticleImagePath(coverPath) : null;

    const articleId = await this.db.instance.transaction(async (tx) => {
      const slug = await resolveUniqueArticleSlug(tx, data.title, data.slug);
      const publishNow = data.status === "PUBLISHED";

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
          videoPublicId: data.videoPublicId ?? null,
          durationSeconds: data.durationSeconds ?? null,
          episodeNumber: data.episodeNumber ?? null,
          podcastGroupId: data.podcastGroupId ?? null,
          previousEpisodeId: data.previousEpisodeId ?? null,
          nextEpisodeId: data.nextEpisodeId ?? null,
          hostName: data.hostName ?? null,
          guestName: data.guestName ?? null,
          guestTitle: data.guestTitle ?? null,
          status: data.status ?? "DRAFT",
          approvalStatus: "APPROVED",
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
        audioPath: articles.audioPath,
      })
      .from(articles)
      .where(and(eq(articles.id, id), isNull(articles.deletedAt)))
      .limit(1);

    if (!current) throw createError(Errors.NotFound);

    if (data.previousEpisodeId === id || data.nextEpisodeId === id) {
      throw createErrorWithMessage(Errors.Validation, "نمی‌توان قسمت قبلی/بعدی را به همین مقاله وصل کرد");
    }
    if (
      data.previousEpisodeId != null &&
      data.nextEpisodeId != null &&
      data.previousEpisodeId === data.nextEpisodeId
    ) {
      throw createErrorWithMessage(Errors.Validation, "قسمت قبلی و بعدی نباید یکسان باشند");
    }

    const normalizedCover = coverPath ? normalizeUploadedArticleImagePath(coverPath) : undefined;
    const nextCover = data.clearCover ? null : normalizedCover !== undefined ? normalizedCover : current.coverImagePath;
    const nextBody = data.body ?? current.body;
    const previousAudio = current.audioPath;

    await this.db.instance.transaction(async (tx) => {
      let slug: string | undefined;
      if (data.slug != null || data.title != null) {
        const [currentRow] = await tx
          .select({ title: articles.title, slug: articles.slug })
          .from(articles)
          .where(eq(articles.id, id))
          .limit(1);

        assertFound(currentRow, Errors.NotFound);
        slug = await resolveUniqueArticleSlug(tx, data.title ?? currentRow.title, data.slug ?? currentRow.slug, id);
      }

      const payload = patchPayload({
        title: data.title,
        excerpt: data.excerpt,
        body: data.body,
        blogPriority: data.blogPriority,
        slug,
        coverImagePath: data.clearCover ? null : normalizedCover,
        audioPath: data.clearAudio ? null : undefined,
        videoPublicId: data.videoPublicId,
        durationSeconds: data.durationSeconds,
        episodeNumber: data.episodeNumber,
        podcastGroupId: data.podcastGroupId,
        previousEpisodeId: data.previousEpisodeId,
        nextEpisodeId: data.nextEpisodeId,
        hostName: data.hostName,
        guestName: data.guestName,
        guestTitle: data.guestTitle,
        status: data.status,
        publishedAt: data.publishedAt,
      });

      payload.approvalStatus = "APPROVED";

      if (data.status === "PUBLISHED" && payload.publishedAt === undefined) {
        const [publishedRow] = await tx
          .select({ publishedAt: articles.publishedAt })
          .from(articles)
          .where(eq(articles.id, id))
          .limit(1);
        if (publishedRow && !publishedRow.publishedAt) {
          payload.publishedAt = new Date();
        }
      }

      if (Object.keys(payload).length > 0) {
        await tx.update(articles).set(payload).where(eq(articles.id, id));
      }

      await this.syncArticleTags(tx, id, data);
    });

    await cleanupRemovedArticleImages(
      this.db,
      id,
      collectArticleImagePaths(current.body, current.coverImagePath),
      collectArticleImagePaths(nextBody, nextCover),
    );

    if (data.clearAudio && previousAudio && isArticleImagePath(previousAudio)) {
      deleteArticleImageFiles([previousAudio]);
    }

    return this.findOne(id);
  }

  async setAudio(id: number, audioPath: string) {
    const [current] = await this.db.instance
      .select({ audioPath: articles.audioPath })
      .from(articles)
      .where(and(eq(articles.id, id), isNull(articles.deletedAt)))
      .limit(1);

    if (!current) throw createError(Errors.NotFound);

    const normalized = normalizeUploadedArticleImagePath(audioPath);
    if (!isArticleImagePath(normalized)) {
      throw createErrorWithMessage(Errors.BadRequest, "مسیر فایل صوتی معتبر نیست.");
    }

    await this.db.instance.update(articles).set({ audioPath: normalized }).where(eq(articles.id, id));

    if (current.audioPath && current.audioPath !== normalized && isArticleImagePath(current.audioPath)) {
      deleteArticleImageFiles([current.audioPath]);
    }

    return this.findOne(id);
  }

  async remove(id: number) {
    const [current] = await this.db.instance
      .select({
        body: articles.body,
        coverImagePath: articles.coverImagePath,
        audioPath: articles.audioPath,
      })
      .from(articles)
      .where(and(eq(articles.id, id), isNull(articles.deletedAt)))
      .limit(1);

    if (!current) throw createError(Errors.NotFound);

    const imagePaths = collectArticleImagePaths(current.body, current.coverImagePath);

    await this.db.instance.update(articles).set({ deletedAt: new Date(), status: "ARCHIVED" }).where(eq(articles.id, id));

    await cleanupDeletedArticleImages(this.db, id, imagePaths);
    if (current.audioPath && isArticleImagePath(current.audioPath)) {
      deleteArticleImageFiles([current.audioPath]);
    }

    return { id, deleted: true };
  }

  async deleteBodyImage(path: string) {
    if (!isArticleImagePath(path)) {
      throw createErrorWithMessage(Errors.BadRequest, "مسیر تصویر معتبر نیست.");
    }

    const normalized = normalizeArticleImagePath(path);
    if (await isArticleImageReferenced(this.db, normalized)) {
      throw createErrorWithMessage(
        Errors.Conflict,
        "این تصویر هنوز در یک مقاله استفاده می‌شود و پس از ذخیره تغییرات حذف خواهد شد.",
      );
    }

    deleteArticleImageFiles([normalized]);

    return { path: normalized, deleted: true };
  }

  private buildFilters(query: AdminArticleListQueryType) {
    const { search, status, tag, authorUserId } = query;

    return and(
      isNull(articles.deletedAt),
      status ? eq(articles.status, status) : undefined,
      tagServiceInstance.articleTagFilter(tag),
      authorUserId ? eq(articles.authorUserId, authorUserId) : undefined,
      persianContainsWhere([articles.title, articles.excerpt, articles.body], search),
    );
  }

  private async syncArticleTags(tx: DbOrTx, articleId: number, data: { tagIds?: number[]; tagSlugs?: string[] }) {
    if (data.tagIds !== undefined) {
      await tagServiceInstance.assertContentTagIds(tx, data.tagIds);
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
