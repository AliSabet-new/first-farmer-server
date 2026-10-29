import { and, asc, count, desc, eq, inArray, isNotNull, isNull, ne, sql } from "drizzle-orm";

import { articles, podcastGroups, users } from "@/config";
import { ErrorDefinitions } from "@/common";
import { buildPagePagination } from "@/common/dto/pagination-query.dto";
import { AppError, DBService, dbServiceInstance } from "@/core";

import { ARTICLE_DETAIL_SELECT } from "@modules/article/article.constants";
import { mergeArticleWhere, publishableArticleWhere } from "@modules/article/article-feed.utils";
import { listingSearchWhere } from "@modules/listing/listing-feed.utils";
import { BLOG_PRIORITY } from "@modules/blog/blog.constants";
import { BLOG_LIST_SELECT, estimateArticleReadingTimeMinutes, toBlogListItem } from "@modules/blog/blog.utils";
import { tagServiceInstance } from "@modules/tag";
import { videoServiceInstance } from "@modules/video";
import type { BlogFeedQuerySchemaType, BlogRecommendedQuerySchemaType } from "@modules/blog/blog.dto";

const episodeSortValue = (item: {
  episodeNumber?: number | null;
  publishedAt?: Date | string | null;
  id: number;
}) => {
  if (item.episodeNumber != null && item.episodeNumber > 0) {
    return item.episodeNumber * 1_000_000_000 + item.id;
  }
  const time = item.publishedAt ? new Date(item.publishedAt).getTime() : 0;
  return (Number.isFinite(time) ? time : 0) + item.id / 1_000_000;
};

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

  async listPodcastGroups() {
    const groups = await this.db.instance
      .select({
        id: podcastGroups.id,
        title: podcastGroups.title,
        slug: podcastGroups.slug,
        description: podcastGroups.description,
        coverImagePath: podcastGroups.coverImagePath,
        sortOrder: podcastGroups.sortOrder,
        episodeCount: sql<number>`(
          SELECT COUNT(*) FROM articles a
          WHERE a.podcast_group_id = podcast_groups.id
            AND a.deleted_at IS NULL
            AND a.status = 'PUBLISHED'
            AND a.approval_status = 'APPROVED'
            AND a.published_at IS NOT NULL
        )`,
      })
      .from(podcastGroups)
      .where(
        and(
          isNull(podcastGroups.deletedAt),
          eq(podcastGroups.isActive, true),
        ),
      )
      .orderBy(asc(podcastGroups.sortOrder), desc(podcastGroups.id));

    const activeGroups = groups.filter((group) => Number(group.episodeCount) > 0);
    if (activeGroups.length === 0) return [];

    const covers = await this.db.instance
      .select({
        podcastGroupId: articles.podcastGroupId,
        coverImagePath: articles.coverImagePath,
        publishedAt: articles.publishedAt,
        id: articles.id,
      })
      .from(articles)
      .where(
        and(
          publishableArticleWhere(articles),
          inArray(
            articles.podcastGroupId,
            activeGroups.map((group) => group.id),
          ),
          isNotNull(articles.coverImagePath),
        ),
      )
      .orderBy(desc(articles.publishedAt), desc(articles.id));

    const coverByGroup = new Map<number, string>();
    for (const row of covers) {
      if (!row.podcastGroupId || !row.coverImagePath?.trim()) continue;
      if (!coverByGroup.has(row.podcastGroupId)) {
        coverByGroup.set(row.podcastGroupId, row.coverImagePath.trim());
      }
    }

    return activeGroups.map((group) => ({
      id: group.id,
      title: group.title,
      slug: group.slug,
      description: group.description,
      coverImagePath: group.coverImagePath?.trim() || coverByGroup.get(group.id) || null,
      sortOrder: group.sortOrder,
      episodeCount: Number(group.episodeCount) || 0,
    }));
  }

  async getPodcastGroupBySlug(slug: string) {
    const [group] = await this.db.instance
      .select({
        id: podcastGroups.id,
        title: podcastGroups.title,
        slug: podcastGroups.slug,
        description: podcastGroups.description,
        coverImagePath: podcastGroups.coverImagePath,
        sortOrder: podcastGroups.sortOrder,
      })
      .from(podcastGroups)
      .where(
        and(
          eq(podcastGroups.slug, slug),
          isNull(podcastGroups.deletedAt),
          eq(podcastGroups.isActive, true),
        ),
      )
      .limit(1);

    if (!group) throw new AppError(...ErrorDefinitions.Resource.NotFound);

    const episodeRows = await this.listGroupEpisodes(group.id);
    const tagMap = await tagServiceInstance.getTagsForArticles(episodeRows.map((row) => row.id));
    const episodes = episodeRows.map((row) =>
      toBlogListItem(row, {
        categoryName: null,
        tags: tagMap.get(row.id) ?? [],
      }),
    );
    const coverImagePath =
      group.coverImagePath?.trim() ||
      episodeRows.find((item) => item.coverImagePath?.trim())?.coverImagePath?.trim() ||
      null;

    return {
      ...group,
      coverImagePath,
      episodeCount: episodes.length,
      episodes,
    };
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

    const { authorFirstName, authorLastName, previousEpisodeId, nextEpisodeId, ...article } = row;

    const podcastGroup = article.podcastGroupId
      ? await this.getActiveGroupSummary(article.podcastGroupId)
      : null;

    const groupEpisodes = article.podcastGroupId
      ? await this.listGroupEpisodes(article.podcastGroupId)
      : [];

    let resolvedPreviousId = previousEpisodeId ?? null;
    let resolvedNextId = nextEpisodeId ?? null;

    if ((!resolvedPreviousId || !resolvedNextId) && groupEpisodes.length > 1) {
      const ordered = [...groupEpisodes].sort(
        (a, b) => episodeSortValue(a) - episodeSortValue(b),
      );
      const index = ordered.findIndex((item) => item.id === article.id);
      if (index >= 0) {
        if (!resolvedPreviousId && index > 0) resolvedPreviousId = ordered[index - 1]!.id;
        if (!resolvedNextId && index < ordered.length - 1) {
          resolvedNextId = ordered[index + 1]!.id;
        }
      }
    }

    const linkedIds = [resolvedPreviousId, resolvedNextId].filter(
      (value): value is number => typeof value === "number" && value > 0 && value !== article.id,
    );

    const missingLinkedIds = linkedIds.filter((linkedId) => !groupEpisodes.some((item) => item.id === linkedId));
    const extraLinkedRows =
      missingLinkedIds.length > 0
        ? await this.db.instance
            .select(BLOG_LIST_SELECT)
            .from(articles)
            .where(and(publishableArticleWhere(articles), inArray(articles.id, missingLinkedIds)))
        : [];

    const candidateRows = [
      ...groupEpisodes,
      ...extraLinkedRows.filter((rowItem) => !groupEpisodes.some((item) => item.id === rowItem.id)),
    ];

    const allIds = [article.id, ...candidateRows.map((item) => item.id)];
    const tagMap = await tagServiceInstance.getTagsForArticles(allIds);
    const linkedById = new Map(
      candidateRows.map((item) => [
        item.id,
        toBlogListItem(item, {
          categoryName: null,
          tags: tagMap.get(item.id) ?? [],
        }),
      ]),
    );

    let videoPlayback: {
      publicId: string;
      playerUrl: string | null;
      hlsUrl: string | null;
      mp4Url: string | null;
      thumbnailUrl: string | null;
      durationSec: number | null;
    } | null = null;

    const videoPublicId = article.videoPublicId?.trim() || null;
    if (videoPublicId) {
      try {
        let embed;
        try {
          embed = await videoServiceInstance.getEmbedByPublicId(videoPublicId);
        } catch {
          embed = await videoServiceInstance.getReadyPlaybackByPublicId(videoPublicId);
        }
        videoPlayback = {
          publicId: embed.publicId,
          playerUrl: embed.playerUrl ?? null,
          hlsUrl: embed.hlsUrl ?? null,
          mp4Url: embed.mp4Url ?? null,
          thumbnailUrl: embed.thumbnailUrl ?? null,
          durationSec: embed.durationSec ?? null,
        };
      } catch {
        videoPlayback = null;
      }
    }

    return {
      ...article,
      previousEpisodeId: resolvedPreviousId,
      nextEpisodeId: resolvedNextId,
      previousEpisode: resolvedPreviousId ? linkedById.get(resolvedPreviousId) ?? null : null,
      nextEpisode: resolvedNextId ? linkedById.get(resolvedNextId) ?? null : null,
      podcastGroup,
      categoryName: null,
      authorName: [authorFirstName, authorLastName].filter(Boolean).join(" ") || null,
      tags: tagMap.get(article.id) ?? [],
      readingTimeMinutes: estimateArticleReadingTimeMinutes(article.body, article.excerpt),
      videoPlayback,
    };
  }

  private async getActiveGroupSummary(groupId: number) {
    const [group] = await this.db.instance
      .select({
        id: podcastGroups.id,
        title: podcastGroups.title,
        slug: podcastGroups.slug,
        description: podcastGroups.description,
        coverImagePath: podcastGroups.coverImagePath,
      })
      .from(podcastGroups)
      .where(
        and(
          eq(podcastGroups.id, groupId),
          isNull(podcastGroups.deletedAt),
          eq(podcastGroups.isActive, true),
        ),
      )
      .limit(1);

    return group ?? null;
  }

  private async listGroupEpisodes(groupId: number) {
    return this.db.instance
      .select(BLOG_LIST_SELECT)
      .from(articles)
      .where(and(publishableArticleWhere(articles), eq(articles.podcastGroupId, groupId)))
      .orderBy(
        sql`CASE WHEN ${articles.episodeNumber} IS NULL THEN 1 ELSE 0 END`,
        asc(articles.episodeNumber),
        asc(articles.publishedAt),
        asc(articles.id),
      );
  }

  private async incrementViewCount(id: number) {
    await this.db.instance
      .update(articles)
      .set({ viewCount: sql`${articles.viewCount} + 1` })
      .where(eq(articles.id, id));
  }
}

export const blogServiceInstance = new BlogService(dbServiceInstance);
