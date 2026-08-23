import { randomUUID } from "crypto";

import { CONVERSATION_MESSAGE_KINDS } from "@/config/schema/enums";
import { AppError } from "@/core";

import { MESSAGE_PREVIEW_MAX_LENGTH } from "@modules/conversation/conversation.constants";

type ConversationMessageKind = (typeof CONVERSATION_MESSAGE_KINDS)[number];

export const parseMessageMetadata = (raw: unknown): Record<string, unknown> | null => {
  if (raw == null) return null;
  if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (!trimmed) return null;
    try {
      const parsed: unknown = JSON.parse(trimmed);
      if (typeof parsed === "object" && parsed !== null && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>;
      }
      return null;
    } catch {
      return null;
    }
  }
  if (typeof raw === "object" && !Array.isArray(raw)) {
    return raw as Record<string, unknown>;
  }
  return null;
};

const attachmentPreviewLabel = (metadata?: Record<string, unknown> | null): string => {
  const mime = typeof metadata?.mimeType === "string" ? metadata.mimeType : "";
  if (mime.startsWith("image/")) return "🖼️ تصویر";
  if (mime.startsWith("video/")) return "🎬 ویدیو";
  if (mime.startsWith("audio/")) return "🎵 صوت";
  return "📎 فایل";
};

export function generateConversationPublicId(): string {
  return randomUUID();
}

export function assertNotSelf(userId: number, targetUserId: number): void {
  if (userId === targetUserId) {
    throw new AppError("امکان شروع گفتگو با خودتان وجود ندارد.", 400);
  }
}

export function buildMessagePreview(
  kind: ConversationMessageKind,
  body: string | null | undefined,
  metadata?: Record<string, unknown> | null,
): string {
  if (kind === "ATTACHMENT") {
    const caption = body?.trim();
    if (caption) return caption.slice(0, MESSAGE_PREVIEW_MAX_LENGTH);
    const meta = parseMessageMetadata(metadata);
    return attachmentPreviewLabel(meta).slice(0, MESSAGE_PREVIEW_MAX_LENGTH);
  }

  if (kind === "LISTING_CARD") {
    return "آگهی اشتراک‌گذاری شد".slice(0, MESSAGE_PREVIEW_MAX_LENGTH);
  }

  if (kind === "SYSTEM") {
    return (body?.trim() || "پیام سیستمی").slice(0, MESSAGE_PREVIEW_MAX_LENGTH);
  }

  const text = body?.trim() || "";
  if (!text) return "پیام";
  return text.slice(0, MESSAGE_PREVIEW_MAX_LENGTH);
}
