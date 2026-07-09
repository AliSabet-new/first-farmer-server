import type { AnyColumn } from "drizzle-orm";

import { users } from "@/config";

export const DEFAULT_AVATAR = "public/avatars/default.webp";

export const PRIVILEGED_ROLES: readonly string[] = ["ADMIN", "SUPER_ADMIN"];

export const LIST_COLUMNS = {
  id: users.id,
  firstName: users.firstName,
  lastName: users.lastName,
  phone: users.phone,
  email: users.email,
  username: users.username,
  avatar: users.avatar,
  role: users.role,
  status: users.status,
  isVerified: users.isVerified,
  isBanned: users.isBanned,
  createdAt: users.createdAt,
};

export const DETAIL_COLUMNS = {
  ...LIST_COLUMNS,
  responseStatus: users.responseStatus,
  smsNotificationsEnabled: users.smsNotificationsEnabled,
  banReason: users.banReason,
  banExpiry: users.banExpiry,
  bannedAt: users.bannedAt,
  updatedAt: users.updatedAt,
};

export const SORT_MAP: Record<string, AnyColumn> = {
  createdAt: users.createdAt,
  id: users.id,
  phone: users.phone,
  firstName: users.firstName,
  role: users.role,
};
