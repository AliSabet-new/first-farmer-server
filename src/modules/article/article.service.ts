import { and, asc, count, desc, eq, isNotNull, isNull, sql } from "drizzle-orm";

import { articles, categories, users } from "@/config";
import { assertFound, ErrorDefinitions, patchPayload } from "@/common";
import { buildPagePagination } from "@/common/dto/pagination-query.dto";
import type { DbOrTx } from "@/common/types/db.types";
import { AppError, DBService, dbServiceInstance } from "@/core";

import { listingSearchWhere, publishedWithinWhere } from "@modules/listing/listing-feed.utils";
import { ARTICLE_DETAIL_SELECT, ARTICLE_LIST_SELECT } from "@modules/article/article.constants";
import { mergeArticleWhere, publishableArticleWhere } from "@modules/article/article-feed.utils";
import { resolveUniqueArticleSlug } from "@modules/article/article.utils";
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
    const { page, limit, sort, search, categoryId, kind, tag, publishedWithin } = query;
    const offset = page * limit;

    const where = mergeArticleWhere(
      publishableArticleWhere(articles),
      listingSearchWhere(articles.title, search),
      categoryId ? eq(articles.categoryId, categoryId) : undefined,
      kind ? eq(articles.kind, kind) : undefined,
      tagServiceInstance.articleTagFilter(tag),
      publishedWithinWhere(articles.publishedAt, publishedWithin),
    );

    const orderBy =
      sort === "oldest" ? [asc(articles.publishedAt), asc(articles.id)] : [desc(articles.publishedAt), desc(articles.id)];

    const [rows, [{ total }]] = await Promise.all([
      this.db.instance
        .select({
          ...ARTICLE_LIST_SELECT,
          categoryName: categories.name,
        })
        .from(articles)
        .leftJoin(categories, eq(articles.categoryId, categories.id))
        .where(where)
        .orderBy(...orderBy)
        .limit(limit)
        .offset(offset),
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
      eq(articles.kind, "NEWS"),
    );

    const rows = await this.db.instance
      .select({
        ...ARTICLE_LIST_SELECT,
        categoryName: categories.name,
      })
      .from(articles)
      .leftJoin(categories, eq(articles.categoryId, categories.id))
      .where(where)
      .orderBy(desc(articles.publishedAt), desc(articles.id))
      .limit(limit);

    const tagMap = await tagServiceInstance.getTagsForArticles(rows.map((row) => row.id));

    return rows
      .filter((row) => Boolean(row.coverImagePath?.trim()))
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
      if (data.categoryId != null) await this.assertCategory(tx, data.categoryId);

      const slug = await resolveUniqueArticleSlug(tx, data.title, data.slug);

      const [inserted] = await tx
        .insert(articles)
        .values({
          authorUserId: userId,
          title: data.title,
          slug,
          excerpt: data.excerpt,
          body: data.body,
          categoryId: data.categoryId ?? null,
          kind: data.kind ?? "ARTICLE",
          coverImagePath: coverPath ?? null,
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

      if (data.categoryId != null) await this.assertCategory(tx, data.categoryId);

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
        categoryId: data.categoryId,
        kind: data.kind,
        slug,
        coverImagePath: coverPath,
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
    await this.db.instance
      .update(articles)
      .set({ deletedAt: new Date(), status: "ARCHIVED" })
      .where(and(eq(articles.id, id), eq(articles.authorUserId, userId), isNull(articles.deletedAt)));

    return { id, deleted: true };
  }

  private async findPublishedRow(extraWhere: ReturnType<typeof and>) {
    const [row] = await this.db.instance
      .select({
        ...ARTICLE_DETAIL_SELECT,
        categoryName: categories.name,
        authorFirstName: users.firstName,
        authorLastName: users.lastName,
      })
      .from(articles)
      .leftJoin(categories, eq(articles.categoryId, categories.id))
      .innerJoin(users, eq(articles.authorUserId, users.id))
      .where(and(publishableArticleWhere(articles), extraWhere))
      .limit(1);

    if (!row) throw new AppError(...ErrorDefinitions.Resource.NotFound);

    const { authorFirstName, authorLastName, categoryName, ...article } = row;
    const tagMap = await tagServiceInstance.getTagsForArticles([article.id]);

    return {
      ...article,
      categoryName: categoryName ?? null,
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

  private async assertCategory(tx: DbOrTx, categoryId: number) {
    const [row] = await tx
      .select({ id: categories.id })
      .from(categories)
      .where(and(eq(categories.id, categoryId), eq(categories.domain, "ARTICLE"), isNull(categories.deletedAt)))
      .limit(1);

    if (!row) throw new AppError("دسته‌بندی انتخاب‌شده معتبر نیست.", 400);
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

  private async packDetail(row: NonNullable<Awaited<ReturnType<typeof this.findRowById>>> & { categoryName?: string | null }) {
    let categoryName = row.categoryName ?? null;

    if (categoryName == null && row.categoryId != null) {
      const [cat] = await this.db.instance
        .select({ name: categories.name })
        .from(categories)
        .where(eq(categories.id, row.categoryId))
        .limit(1);
      categoryName = cat?.name ?? null;
    }

    const tagMap = await tagServiceInstance.getTagsForArticles([row.id]);

    return { ...row, categoryName, tags: tagMap.get(row.id) ?? [] };
  }
}

export const articleServiceInstance = new ArticleService(dbServiceInstance);
