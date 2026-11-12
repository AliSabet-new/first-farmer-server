import { z } from "zod";

import { iranPhoneSchema } from "@/common/utils/phone";
import { ROLES, STATUSES, USER_RESPONSE_STATUSES } from "@/config/schema/enums";

const SORTABLE_FIELDS = ["createdAt", "id", "phone", "firstName", "role"] as const;

export const FindUsersQuery = z.object({
  page: z.coerce.number().int().min(0).default(0),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  sort: z.enum(SORTABLE_FIELDS).default("createdAt"),
  order: z.enum(["asc", "desc"]).default("desc"),
  search: z.string().trim().min(1).max(100).optional(),
  role: z.enum(ROLES).optional(),
  status: z.enum(STATUSES).optional(),
  isVerified: z.coerce.boolean().optional(),
  isBanned: z.coerce.boolean().optional(),
});

const permissionIdsSchema = z.preprocess((value) => {
  if (value == null || value === "") return undefined;
  if (Array.isArray(value)) return value;
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed) return undefined;
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) return parsed;
    } catch {
      /* comma-separated fallback */
    }
    return trimmed.split(",").map((part) => part.trim()).filter(Boolean);
  }
  return value;
}, z.array(z.coerce.number().int().positive()).optional());

const userFields = {
  firstName: z.string().trim().max(100).optional().nullable(),
  lastName: z.string().trim().max(100).optional().nullable(),
  email: z.string().trim().email().max(255).optional().nullable(),
  username: z.string().trim().min(3).max(50).optional().nullable(),
  role: z.enum(ROLES).optional(),
  status: z.enum(STATUSES).optional(),
  isVerified: z.coerce.boolean().optional(),
  isBanned: z.coerce.boolean().optional(),
  banReason: z.string().trim().max(1000).optional().nullable(),
  banExpiry: z.coerce.date().optional().nullable(),
  responseStatus: z.enum(USER_RESPONSE_STATUSES).optional(),
  smsNotificationsEnabled: z.coerce.boolean().optional(),
  clearAvatar: z.coerce.boolean().optional(),
  /** STAFF only — FK ids into admin_permissions (users slug rejected server-side). */
  permissionIds: permissionIdsSchema,
} as const;

const refineUserBanFields = (data: { isBanned?: boolean; banReason?: string | null }, ctx: z.RefinementCtx) => {
  if (data.isBanned !== true) return;
  const reason = data.banReason?.trim();
  if (!reason || reason.length < 3) {
    ctx.addIssue({
      code: "custom",
      message: "برای مسدود کردن کاربر، وارد کردن دلیل (حداقل ۳ کاراکتر) الزامی است.",
      path: ["banReason"],
    });
  }
};

export const CreateUserBody = z
  .object({
    phone: iranPhoneSchema,
    ...userFields,
  })
  .superRefine(refineUserBanFields);

export const UpdateUserBody = z
  .object({
    phone: iranPhoneSchema.optional(),
    ...userFields,
  })
  .superRefine(refineUserBanFields);

export const AdjustUserWalletBody = z.object({
  amount: z.coerce.number().positive("مبلغ باید بیشتر از صفر باشد"),
  direction: z.enum(["credit", "debit"]),
  description: z.string().trim().min(1).max(500).optional(),
  /** When debiting, allow balance to go negative within the user's credit limit. */
  allowCredit: z.coerce.boolean().optional().default(false),
});

export const SetUserWalletCreditLimitBody = z.object({
  creditLimit: z.coerce.number().min(0, "سقف اعتبار نمی‌تواند منفی باشد"),
  description: z.string().trim().min(1).max(500).optional(),
});

export const SetUserWalletLockBody = z.object({
  locked: z.boolean(),
  reason: z.enum(["ADMIN", "FRAUD"]).optional().default("ADMIN"),
  description: z.string().trim().min(1).max(500).optional(),
});

export type FindUsersQueryType = z.infer<typeof FindUsersQuery>;
export type CreateUserBodyType = z.infer<typeof CreateUserBody>;
export type UpdateUserBodyType = z.infer<typeof UpdateUserBody>;
export type AdjustUserWalletBodyType = z.infer<typeof AdjustUserWalletBody>;
export type SetUserWalletCreditLimitBodyType = z.infer<typeof SetUserWalletCreditLimitBody>;
export type SetUserWalletLockBodyType = z.infer<typeof SetUserWalletLockBody>;
