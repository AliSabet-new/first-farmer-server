import type { AnyColumn } from "drizzle-orm";

import { users } from "@/config";
import { ADMIN_PANEL_ROLES } from "@modules/admin/admin-permissions";

export const DEFAULT_AVATAR = "public/avatars/default.webp";

/** Roles that can open the admin panel. */
export const PRIVILEGED_ROLES: readonly string[] = ADMIN_PANEL_ROLES;

/** Only SUPER_ADMIN may assign any admin-panel role. */
export const ADMIN_ASSIGN_ROLES: readonly string[] = ADMIN_PANEL_ROLES;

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
  lastEntryChannel: users.lastEntryChannel,
  lastEntryPath: users.lastEntryPath,
  lastEntryAt: users.lastEntryAt,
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
