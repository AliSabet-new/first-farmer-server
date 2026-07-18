import { events } from "@/config";

export const EVENT_LIST_SELECT = {
  id: events.id,
  title: events.title,
  slug: events.slug,
  startsAt: events.startsAt,
  endsAt: events.endsAt,
  publishedAt: events.publishedAt,
  location: events.location,
  description: events.description,
  category: events.category,
  executor: events.executor,
  sponsor: events.sponsor,
  createdAt: events.createdAt,
} as const;

export const EVENT_DETAIL_SELECT = {
  ...EVENT_LIST_SELECT,
  description: events.description,
  updatedAt: events.updatedAt,
} as const;

export const MAX_EVENT_MEDIA = 11;
