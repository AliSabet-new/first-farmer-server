import { articles, users } from "@/config";

export const ARTICLE_LIST_SELECT = {
  id: articles.id,
  title: articles.title,
  slug: articles.slug,
  excerpt: articles.excerpt,
  coverImagePath: articles.coverImagePath,
  audioPath: articles.audioPath,
  videoPublicId: articles.videoPublicId,
  durationSeconds: articles.durationSeconds,
  episodeNumber: articles.episodeNumber,
  podcastGroupId: articles.podcastGroupId,
  hostName: articles.hostName,
  guestName: articles.guestName,
  guestTitle: articles.guestTitle,
  kind: articles.kind,
  blogPriority: articles.blogPriority,
  publishedAt: articles.publishedAt,
  viewCount: articles.viewCount,
  createdAt: articles.createdAt,
};

export const ARTICLE_DETAIL_SELECT = {
  ...ARTICLE_LIST_SELECT,
  previousEpisodeId: articles.previousEpisodeId,
  nextEpisodeId: articles.nextEpisodeId,
  // podcastGroupId already on list select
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
};
