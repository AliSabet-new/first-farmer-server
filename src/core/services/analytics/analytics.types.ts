import type {
  ANALYTICS_PLATFORMS,
  ENTRY_CHANNELS,
  TRACKABLE_ENTITY_TYPES,
  TRACK_EVENT_TYPES,
} from "@/config/schema/enums";

export type TrackableEntityType = (typeof TRACKABLE_ENTITY_TYPES)[number];
export type TrackEventType = (typeof TRACK_EVENT_TYPES)[number];
export type AnalyticsPlatform = (typeof ANALYTICS_PLATFORMS)[number];
export type EntryChannel = (typeof ENTRY_CHANNELS)[number];

export type RecordTrackEventInput = {
  sessionPublicId?: string;
  userId?: number;
  visitorHash: string;
  userAgent?: string;
  platform?: AnalyticsPlatform;
  eventType: TrackEventType;
  entityType: TrackableEntityType;
  entityId: number;
  referrerPath?: string;
  metadata?: Record<string, unknown>;
  dedupeWindow?: "day" | "none";
};

export type TrackSessionContext = {
  sessionPublicId: string;
  sessionId: number;
  visitorHash: string;
};
