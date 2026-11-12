import webpush from "web-push";
import { count, eq, sql } from "drizzle-orm";

import {
  WEB_PUSH_VAPID_PRIVATE_KEY,
  WEB_PUSH_VAPID_PUBLIC_KEY,
  WEB_PUSH_VAPID_SUBJECT,
} from "@/common/constants";
import { webPushSubscriptions } from "@/config";
import { DBService, dbServiceInstance } from "@/core";

export type WebPushPayload = {
  title: string;
  body: string;
  url?: string | null;
};

const configured = Boolean(WEB_PUSH_VAPID_PUBLIC_KEY && WEB_PUSH_VAPID_PRIVATE_KEY);

if (configured) {
  webpush.setVapidDetails(WEB_PUSH_VAPID_SUBJECT, WEB_PUSH_VAPID_PUBLIC_KEY, WEB_PUSH_VAPID_PRIVATE_KEY);
}

export class WebPushService {
  constructor(private readonly db: DBService) {}

  isConfigured() {
    return configured;
  }

  publicKey() {
    return WEB_PUSH_VAPID_PUBLIC_KEY;
  }

  async saveSubscription(
    userId: number,
    input: { endpoint: string; p256dh: string; auth: string; userAgent?: string | null },
  ) {
    await this.db.instance
      .insert(webPushSubscriptions)
      .values({
        userId,
        endpoint: input.endpoint,
        p256dh: input.p256dh,
        auth: input.auth,
        userAgent: input.userAgent?.slice(0, 255) ?? null,
      })
      .onDuplicateKeyUpdate({
        set: {
          userId,
          p256dh: input.p256dh,
          auth: input.auth,
          userAgent: input.userAgent?.slice(0, 255) ?? null,
        },
      });
  }

  async removeSubscription(userId: number, endpoint: string) {
    await this.db.instance
      .delete(webPushSubscriptions)
      .where(eq(webPushSubscriptions.endpoint, endpoint));
    return { userId };
  }

  async stats() {
    const [devices] = await this.db.instance.select({ total: count() }).from(webPushSubscriptions);
    const [people] = await this.db.instance
      .select({ total: sql<number>`count(distinct ${webPushSubscriptions.userId})` })
      .from(webPushSubscriptions);
    return {
      enabled: configured,
      devices: devices?.total ?? 0,
      users: Number(people?.total ?? 0),
    };
  }

  async sendToUser(userId: number, payload: WebPushPayload) {
    if (!configured) return { sent: 0, failed: 0 };
    const rows = await this.db.instance
      .select()
      .from(webPushSubscriptions)
      .where(eq(webPushSubscriptions.userId, userId));
    return this.deliver(rows, payload);
  }

  async sendToAll(payload: WebPushPayload) {
    if (!configured) return { sent: 0, failed: 0 };
    const rows = await this.db.instance.select().from(webPushSubscriptions);
    return this.deliver(rows, payload);
  }

  private async deliver(
    rows: Array<{ id: number; endpoint: string; p256dh: string; auth: string }>,
    payload: WebPushPayload,
  ) {
    if (rows.length === 0) return { sent: 0, failed: 0 };
    const body = JSON.stringify({
      title: payload.title,
      body: payload.body,
      url: payload.url || "/",
      dir: "rtl",
      lang: "fa",
    });
    let sent = 0;
    let failed = 0;
    await Promise.all(
      rows.map(async (row) => {
        try {
          await webpush.sendNotification(
            {
              endpoint: row.endpoint,
              keys: { p256dh: row.p256dh, auth: row.auth },
            },
            body,
          );
          sent += 1;
        } catch (error) {
          const status = statusCode(error);
          if (status === 404 || status === 410) {
            await this.db.instance.delete(webPushSubscriptions).where(eq(webPushSubscriptions.id, row.id));
            return;
          }
          failed += 1;
          console.error("[push] send failed", status ?? "", error instanceof Error ? error.message : error);
        }
      }),
    );
    return { sent, failed };
  }
}

const statusCode = (error: unknown) => {
  if (error && typeof error === "object" && "statusCode" in error) {
    const code = (error as { statusCode?: unknown }).statusCode;
    return typeof code === "number" ? code : null;
  }
  return null;
};

export const webPushServiceInstance = new WebPushService(dbServiceInstance);
