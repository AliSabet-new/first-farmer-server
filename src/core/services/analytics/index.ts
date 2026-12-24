export { AnalyticsService, analyticsServiceInstance } from "@/core/services/analytics/analytics.service";
export type {
  AnalyticsPlatform,
  EntryChannel,
  RecordTrackEventInput,
  TrackEventType,
  TrackSessionContext,
  TrackableEntityType,
} from "@/core/services/analytics/analytics.types";
export {
  buildTrackDedupeKey,
  buildVisitorHash,
  detectAnalyticsPlatform,
} from "@/core/services/analytics/analytics.utils";
export { trackSessionMiddleware, TRACK_SESSION_COOKIE } from "@/core/middlewares/analytics/track-session.middleware";
