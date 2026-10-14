import type { AnyColumn } from "drizzle-orm";

import { notifications } from "@/config";

export const WS_EVENTS = {
  PRIVATE: "notification:private",
  PUBLIC: "notification:public",
} as const;

export const LIST_COLUMNS = {
  id: notifications.id,
  userId: notifications.userId,
  type: notifications.type,
  status: notifications.status,
  title: notifications.title,
  createdAt: notifications.createdAt,
};

export const DETAIL_COLUMNS = {
  id: notifications.id,
  userId: notifications.userId,
  type: notifications.type,
  status: notifications.status,
  title: notifications.title,
  message: notifications.message,
  actionUrl: notifications.actionUrl,
  imageUrl: notifications.imageUrl,
  metadata: notifications.metadata,
  readAt: notifications.readAt,
  createdAt: notifications.createdAt,
  updatedAt: notifications.updatedAt,
  deletedAt: notifications.deletedAt,
};

export const SORT_MAP: Record<string, AnyColumn> = {
  createdAt: notifications.createdAt,
  id: notifications.id,
  type: notifications.type,
  status: notifications.status,
};
