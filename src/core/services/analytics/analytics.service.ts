import { randomUUID } from "crypto";
import { and, eq, sql } from "drizzle-orm";

import { anonymousSessions, entityMetrics, trackEvents, users } from "@/config/schema/tables";
import { DBService, dbServiceInstance } from "@/core/services/database/database.service";
import type { EntryChannel, RecordTrackEventInput, TrackSessionContext } from "@/core/services/analytics/analytics.types";
import { buildTrackDedupeKey, detectAnalyticsPlatform, eventDateBucket } from "@/core/services/analytics/analytics.utils";

export class AnalyticsService {
  constructor(private readonly db: DBService) {}

  async resolveSession(input: {
    sessionPublicId?: string;
    userId?: number;
    visitorHash: string;
    userAgent?: string;
    platform?: RecordTrackEventInput["platform"];
  }): Promise<TrackSessionContext> {
    const publicId = input.sessionPublicId?.trim() || randomUUID();
    const platform = input.platform ?? detectAnalyticsPlatform(input.userAgent);

    const [existing] = await this.db.instance
      .select({ id: anonymousSessions.id, publicId: anonymousSessions.publicId })
      .from(anonymousSessions)
      .where(eq(anonymousSessions.publicId, publicId))
      .limit(1);

    if (existing) {
      await this.db.instance
        .update(anonymousSessions)
        .set({
          lastSeenAt: new Date(),
          userId: input.userId,
          userAgent: input.userAgent,
          platform,
          visitorHash: input.visitorHash,
        })
        .where(eq(anonymousSessions.id, existing.id));

      return { sessionId: existing.id, sessionPublicId: existing.publicId, visitorHash: input.visitorHash };
    }

    await this.db.instance.insert(anonymousSessions).values({
      publicId,
      visitorHash: input.visitorHash,
      userId: input.userId,
      userAgent: input.userAgent,
      platform,
      lastSeenAt: new Date(),
    });

    const [created] = await this.db.instance
      .select({ id: anonymousSessions.id, publicId: anonymousSessions.publicId })
      .from(anonymousSessions)
      .where(eq(anonymousSessions.publicId, publicId))
      .limit(1);

    return { sessionId: created.id, sessionPublicId: created.publicId, visitorHash: input.visitorHash };
  }

  async recordEntry(input: {
    sessionPublicId?: string;
    userId?: number;
    visitorHash: string;
    userAgent?: string;
    channel: Exclude<EntryChannel, "unknown">;
    path: string;
  }): Promise<{ channel: EntryChannel; sessionPublicId: string }> {
    const session = await this.resolveSession(input);

    const [existing] = await this.db.instance
      .select({
        entryChannel: anonymousSessions.entryChannel,
        entryPath: anonymousSessions.entryPath,
      })
      .from(anonymousSessions)
      .where(eq(anonymousSessions.id, session.sessionId))
      .limit(1);

    const nextPath = existing?.entryPath || input.path;

    await this.db.instance
      .update(anonymousSessions)
      .set({
        entryChannel: input.channel,
        entryPath: nextPath,
        lastSeenAt: new Date(),
        ...(input.userId ? { userId: input.userId } : {}),
      })
      .where(eq(anonymousSessions.id, session.sessionId));

    if (input.userId) {
      await this.db.instance
        .update(users)
        .set({
          lastEntryChannel: input.channel,
          lastEntryPath: input.path,
          lastEntryAt: new Date(),
        })
        .where(eq(users.id, input.userId));
    }

    return { channel: input.channel, sessionPublicId: session.sessionPublicId };
  }

  async recordEvent(input: RecordTrackEventInput): Promise<{ recorded: boolean; sessionPublicId: string }> {
    const session = await this.resolveSession(input);
    const dedupeWindow = input.dedupeWindow ?? (input.eventType === "VIEW" ? "day" : "none");
    const dedupeKey = buildTrackDedupeKey({
      sessionPublicId: session.sessionPublicId,
      entityType: input.entityType,
      entityId: input.entityId,
      eventType: input.eventType,
      window: dedupeWindow,
    });

    try {
      await this.db.instance.insert(trackEvents).values({
        sessionId: session.sessionId,
        userId: input.userId,
        eventType: input.eventType,
        entityType: input.entityType,
        entityId: input.entityId,
        dedupeKey,
        referrerPath: input.referrerPath,
        metadata: input.metadata,
        eventDate: eventDateBucket(),
      });
    } catch (error) {
      if ((error as { errno?: number }).errno === 1062) {
        return { recorded: false, sessionPublicId: session.sessionPublicId };
      }
      throw error;
    }

    await this.bumpEntityMetrics(input.entityType, input.entityId, input.eventType, dedupeKey != null);
    return { recorded: true, sessionPublicId: session.sessionPublicId };
  }

  async recordView(input: Omit<RecordTrackEventInput, "eventType">) {
    return this.recordEvent({ ...input, eventType: "VIEW" });
  }

  async getEntityMetrics(entityType: RecordTrackEventInput["entityType"], entityId: number) {
    const [row] = await this.db.instance
      .select()
      .from(entityMetrics)
      .where(and(eq(entityMetrics.entityType, entityType), eq(entityMetrics.entityId, entityId)))
      .limit(1);

    return row ?? null;
  }

  private async bumpEntityMetrics(
    entityType: RecordTrackEventInput["entityType"],
    entityId: number,
    eventType: RecordTrackEventInput["eventType"],
    isUnique: boolean,
  ) {
    const viewInc = eventType === "VIEW" ? 1 : 0;
    const uniqueViewInc = eventType === "VIEW" && isUnique ? 1 : 0;
    const impressionInc = eventType === "IMPRESSION" ? 1 : 0;
    const clickInc = eventType === "CLICK" ? 1 : 0;
    const contactInc = eventType === "CONTACT" ? 1 : 0;
    const shareInc = eventType === "SHARE" ? 1 : 0;
    const saveInc = eventType === "SAVE" ? 1 : 0;
    const lastViewedAt = eventType === "VIEW" ? new Date() : null;

    await this.db.instance.execute(sql`
      INSERT INTO entity_metrics (
        entity_type, entity_id,
        view_count, unique_view_count, impression_count,
        click_count, contact_count, share_count, save_count,
        last_viewed_at, updated_at
      ) VALUES (
        ${entityType}, ${entityId},
        ${viewInc}, ${uniqueViewInc}, ${impressionInc},
        ${clickInc}, ${contactInc}, ${shareInc}, ${saveInc},
        ${lastViewedAt}, CURRENT_TIMESTAMP(3)
      )
      ON DUPLICATE KEY UPDATE
        view_count = view_count + ${viewInc},
        unique_view_count = unique_view_count + ${uniqueViewInc},
        impression_count = impression_count + ${impressionInc},
        click_count = click_count + ${clickInc},
        contact_count = contact_count + ${contactInc},
        share_count = share_count + ${shareInc},
        save_count = save_count + ${saveInc},
        last_viewed_at = CASE WHEN ${viewInc} > 0 THEN CURRENT_TIMESTAMP(3) ELSE last_viewed_at END,
        updated_at = CURRENT_TIMESTAMP(3)
    `);
  }
}

export const analyticsServiceInstance = new AnalyticsService(dbServiceInstance);
