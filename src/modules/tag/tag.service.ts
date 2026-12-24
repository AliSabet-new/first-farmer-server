import { and, asc, desc, eq, inArray, isNull, or, sql } from "drizzle-orm";

import { articleTags, articles, tags, videoTags, videos } from "@/config";
import type { DbOrTx } from "@/common/types/db.types";
import { persianContainsWhere } from "@/common/utils/persian-search.utils";
import { AppError, DBService, dbServiceInstance } from "@/core";

import { slugifyTagName, type TagRecord } from "@modules/tag/tag.utils";

const CONTENT_SCOPE = "CONTENT" as const;
const normalizeMosaicStyle = (style: string | null | undefined) => style ?? "AUTO";
const PARTITION_SIZE = 7;

const tehranDayKey = (value: Date | string | null | undefined) => {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Tehran",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
};

export class TagService {
  constructor(private readonly db: DBService) {}

  async listContentTags(search?: string) {
    const baseTags = await this.db.instance
      .select({
        id: tags.id,
        name: tags.name,
        slug: tags.slug,
        displayStyle: tags.displayStyle,
        isBold: tags.isBold,
        sortOrder: tags.sortOrder,
        icon: tags.icon,
      })
      .from(tags)
      .where(
        and(
          eq(tags.scope, CONTENT_SCOPE),
          persianContainsWhere([tags.name, tags.slug], search),
        ),
      )
      .orderBy(asc(tags.sortOrder), desc(tags.isBold), asc(tags.name))
      .limit(100);

    if (baseTags.length === 0) return [];

    const tagIds = baseTags.map((tag) => tag.id);
    const linked = await this.db.instance
      .select({
        tagId: articleTags.tagId,
        coverImagePath: articles.coverImagePath,
        publishedAt: articles.publishedAt,
        createdAt: articles.createdAt,
      })
      .from(articleTags)
      .innerJoin(articles, eq(articles.id, articleTags.articleId))
      .where(
        and(
          inArray(articleTags.tagId, tagIds),
          eq(articles.status, "PUBLISHED"),
          eq(articles.approvalStatus, "APPROVED"),
          isNull(articles.deletedAt),
        ),
      )
      .orderBy(sql`COALESCE(${articles.publishedAt}, ${articles.createdAt}) DESC`);

    const coverByTag = new Map<number, string>();
    const countByTag = new Map<number, number>();
    const todayCountByTag = new Map<number, number>();
    const todayKey = tehranDayKey(new Date());
    for (const row of linked) {
      countByTag.set(row.tagId, (countByTag.get(row.tagId) ?? 0) + 1);
      if (todayKey && tehranDayKey(row.publishedAt ?? row.createdAt) === todayKey) {
        todayCountByTag.set(row.tagId, (todayCountByTag.get(row.tagId) ?? 0) + 1);
      }
      const cover = row.coverImagePath?.trim();
      if (cover && !coverByTag.has(row.tagId)) {
        coverByTag.set(row.tagId, cover);
      }
    }

    return baseTags.map((tag, idx) => ({
      id: tag.id,
      name: tag.name,
      slug: tag.slug,
      displayStyle: normalizeMosaicStyle(tag.displayStyle),
      isBold: Boolean(tag.isBold),
      sortOrder: tag.sortOrder ?? 0,
      icon: tag.icon ?? null,
      groupIndex: Math.floor(idx / PARTITION_SIZE),
      indexInGroup: idx % PARTITION_SIZE,
      postCount: countByTag.get(tag.id) ?? 0,
      todayCount: todayCountByTag.get(tag.id) ?? 0,
      coverImagePath: coverByTag.get(tag.id) ?? null,
    }));
  }

  async createContentTag(name: string, slug?: string) {
    const normalizedName = name.trim();
    if (!normalizedName) throw new AppError("نام برچسب الزامی است.", 400);

    const finalSlug = (slug?.trim() || slugifyTagName(normalizedName)).slice(0, 255);

    const [existing] = await this.db.instance
      .select({ id: tags.id, name: tags.name, slug: tags.slug })
      .from(tags)
      .where(and(eq(tags.scope, CONTENT_SCOPE), eq(tags.slug, finalSlug)))
      .limit(1);

    if (existing) return existing;

    const [inserted] = await this.db.instance
      .insert(tags)
      .values({ name: normalizedName, slug: finalSlug, scope: CONTENT_SCOPE })
      .$returningId();

    if (!inserted) throw new AppError("ایجاد برچسب ناموفق بود.", 500);

    return { id: inserted.id, name: normalizedName, slug: finalSlug };
  }

  async ensureTagIds(tx: DbOrTx, namesOrSlugs: string[]): Promise<number[]> {
    const unique = [...new Set(namesOrSlugs.map((item) => item.trim()).filter(Boolean))];
    if (unique.length === 0) return [];

    const ids: number[] = [];

    for (const value of unique) {
      const [bySlug] = await tx
        .select({ id: tags.id })
        .from(tags)
        .where(and(eq(tags.scope, CONTENT_SCOPE), eq(tags.slug, value)))
        .limit(1);

      if (bySlug) {
        ids.push(bySlug.id);
        continue;
      }

      const [byName] = await tx
        .select({ id: tags.id })
        .from(tags)
        .where(and(eq(tags.scope, CONTENT_SCOPE), eq(tags.name, value)))
        .limit(1);

      if (byName) {
        ids.push(byName.id);
        continue;
      }

      const slug = slugifyTagName(value);
      const [inserted] = await tx
        .insert(tags)
        .values({ name: value, slug, scope: CONTENT_SCOPE })
        .onDuplicateKeyUpdate({ set: { name: sql`VALUES(name)` } })
        .$returningId();

      if (inserted) {
        ids.push(inserted.id);
        continue;
      }

      const [resolved] = await tx
        .select({ id: tags.id })
        .from(tags)
        .where(and(eq(tags.scope, CONTENT_SCOPE), eq(tags.slug, slug)))
        .limit(1);

      if (resolved) ids.push(resolved.id);
    }

    return [...new Set(ids)];
  }

  async assertContentTagIds(tx: DbOrTx, tagIds: number[]) {
    if (tagIds.length === 0) return;

    const rows = await tx
      .select({ id: tags.id })
      .from(tags)
      .where(and(inArray(tags.id, tagIds), eq(tags.scope, CONTENT_SCOPE)));

    const found = new Set(rows.map((row) => row.id));
    const missing = tagIds.filter((id) => !found.has(id));
    if (missing.length > 0) {
      throw new AppError("یک یا چند برچسب انتخاب‌شده معتبر نیست.", 400);
    }
  }

  async replaceArticleTags(tx: DbOrTx, articleId: number, tagIds: number[]) {
    await tx.delete(articleTags).where(eq(articleTags.articleId, articleId));
    if (tagIds.length === 0) return;

    await tx.insert(articleTags).values(tagIds.map((tagId) => ({ articleId, tagId })));
  }

  async replaceVideoTags(tx: DbOrTx, videoId: number, tagIds: number[]) {
    await tx.delete(videoTags).where(eq(videoTags.videoId, videoId));
    if (tagIds.length === 0) return;

    await tx.insert(videoTags).values(tagIds.map((tagId) => ({ videoId, tagId })));
  }

  async getTagsForArticles(articleIds: number[]): Promise<Map<number, TagRecord[]>> {
    const map = new Map<number, TagRecord[]>();
    if (articleIds.length === 0) return map;

    const rows = await this.db.instance
      .select({
        articleId: articleTags.articleId,
        id: tags.id,
        name: tags.name,
        slug: tags.slug,
      })
      .from(articleTags)
      .innerJoin(tags, eq(articleTags.tagId, tags.id))
      .where(inArray(articleTags.articleId, articleIds))
      .orderBy(asc(tags.name));

    for (const row of rows) {
      const list = map.get(row.articleId) ?? [];
      list.push({ id: row.id, name: row.name, slug: row.slug });
      map.set(row.articleId, list);
    }

    return map;
  }

  async getTagsForVideos(videoIds: number[]): Promise<Map<number, TagRecord[]>> {
    const map = new Map<number, TagRecord[]>();
    if (videoIds.length === 0) return map;

    const rows = await this.db.instance
      .select({
        videoId: videoTags.videoId,
        id: tags.id,
        name: tags.name,
        slug: tags.slug,
      })
      .from(videoTags)
      .innerJoin(tags, eq(videoTags.tagId, tags.id))
      .where(inArray(videoTags.videoId, videoIds))
      .orderBy(asc(tags.name));

    for (const row of rows) {
      const list = map.get(row.videoId) ?? [];
      list.push({ id: row.id, name: row.name, slug: row.slug });
      map.set(row.videoId, list);
    }

    return map;
  }

  articleTagFilter(tagSlug?: string) {
    if (!tagSlug?.trim()) return undefined;

    return sql`EXISTS (
      SELECT 1
      FROM article_tags at
      INNER JOIN tags t ON t.id = at.tag_id
      WHERE at.article_id = ${articles.id}
        AND t.slug = ${tagSlug.trim()}
        AND t.scope = ${CONTENT_SCOPE}
    )`;
  }

  videoTagFilter(tagSlug?: string) {
    if (!tagSlug?.trim()) return undefined;

    return sql`EXISTS (
      SELECT 1
      FROM video_tags vt
      INNER JOIN tags t ON t.id = vt.tag_id
      WHERE vt.video_id = ${videos.id}
        AND t.slug = ${tagSlug.trim()}
        AND t.scope = ${CONTENT_SCOPE}
    )`;
  }

  videoTagsFilter(tagSlugs?: string[]) {
    if (!tagSlugs?.length) return undefined;
    if (tagSlugs.length === 1) return this.videoTagFilter(tagSlugs[0]);

    const filters = tagSlugs.map((slug) => this.videoTagFilter(slug)).filter(Boolean);
    return filters.length > 0 ? or(...filters) : undefined;
  }
}

export const tagServiceInstance = new TagService(dbServiceInstance);
