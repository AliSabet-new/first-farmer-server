import { and, asc, count, desc, eq, isNull, like, or } from "drizzle-orm";

import { articles, categories, users } from "@/config";
import { assertFound, createError, Errors, patchPayload } from "@/common";
import type { DbOrTx } from "@/common/types/db.types";
import { AppError, DBService, dbServiceInstance } from "@/core";
import { notificationServiceInstance } from "@modules/notification/notification.service";

import { AdminUtils } from "@modules/admin/admin.utils";
import { ARTICLE_ADMIN_LIST_SELECT } from "@modules/article/article.constants";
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
        .leftJoin(categories, eq(articles.categoryId, categories.id))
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
      .leftJoin(categories, eq(articles.categoryId, categories.id))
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

    return this.db.instance.transaction(async (tx) => {
      if (data.categoryId != null) await this.assertCategory(tx, data.categoryId);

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
          categoryId: data.categoryId ?? null,
          kind: data.kind ?? "ARTICLE",
          coverImagePath: coverPath ?? null,
          status: data.status ?? "DRAFT",
          approvalStatus: data.approvalStatus ?? "PENDING",
          publishedAt: data.publishedAt ?? (publishNow ? new Date() : null),
        })
        .$returningId();

      assertFound(inserted, Errors.Internal);

      if (data.tagSlugs?.length) {
        const tagIds = await tagServiceInstance.ensureTagIds(tx, data.tagSlugs);
        await tagServiceInstance.replaceArticleTags(tx, inserted.id, tagIds);
      }

      return this.findOne(inserted.id);
    });
  }

  async update(id: number, data: AdminArticleUpdateBodyType, coverPath?: string) {
    await this.assertExists(id);

    return this.db.instance.transaction(async (tx) => {
      if (data.categoryId != null) await this.assertCategory(tx, data.categoryId);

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
        categoryId: data.categoryId,
        kind: data.kind,
        slug,
        coverImagePath: coverPath,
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

      if (data.tagSlugs) {
        const tagIds = await tagServiceInstance.ensureTagIds(tx, data.tagSlugs);
        await tagServiceInstance.replaceArticleTags(tx, id, tagIds);
      }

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
            actionUrl: `/articles/${id}`,
          });
        }
      }

      return this.findOne(id);
    });
  }

  async remove(id: number) {
    await this.assertExists(id);
    await this.db.instance
      .update(articles)
      .set({ deletedAt: new Date(), status: "ARCHIVED" })
      .where(eq(articles.id, id));
    return { id, deleted: true };
  }

  private buildFilters(query: AdminArticleListQueryType) {
    const { search, approvalStatus, status, categoryId, kind, tag, authorUserId } = query;

    return and(
      isNull(articles.deletedAt),
      approvalStatus ? eq(articles.approvalStatus, approvalStatus) : undefined,
      status ? eq(articles.status, status) : undefined,
      categoryId ? eq(articles.categoryId, categoryId) : undefined,
      kind ? eq(articles.kind, kind) : undefined,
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

  private async assertExists(id: number) {
    const [row] = await this.db.instance
      .select({ id: articles.id })
      .from(articles)
      .where(and(eq(articles.id, id), isNull(articles.deletedAt)))
      .limit(1);

    if (!row) throw createError(Errors.NotFound);
  }

  private async assertCategory(tx: DbOrTx, categoryId: number) {
    const [row] = await tx
      .select({ id: categories.id })
      .from(categories)
      .where(and(eq(categories.id, categoryId), eq(categories.domain, "ARTICLE"), isNull(categories.deletedAt)))
      .limit(1);

    if (!row) throw new AppError("دسته‌بندی انتخاب‌شده معتبر نیست.", 400);
  }
}

export const adminArticleService = new AdminArticleService(dbServiceInstance);
