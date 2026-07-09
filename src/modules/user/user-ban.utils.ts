export type UserBanFields = {
  isBanned: boolean;
  banReason?: string | null;
  banExpiry?: Date | null;
  bannedAt?: Date | null;
};

const formatBanDate = (value: Date) =>
  value.toLocaleDateString("fa-IR", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });

/** Ban stays active through the end of the expiry calendar day. */
export const getBanExpiryEnd = (banExpiry: Date) => {
  const end = new Date(banExpiry);
  end.setHours(23, 59, 59, 999);
  return end;
};

export const isUserBanActive = (user: UserBanFields, now = new Date()) => {
  if (!user.isBanned) return false;
  if (user.banExpiry && now.getTime() > getBanExpiryEnd(user.banExpiry).getTime()) return false;
  return true;
};

export const buildUserBanMessage = (user: UserBanFields) => {
  const parts = ["حساب کاربری شما مسدود شده است."];
  const reason = user.banReason?.trim();
  if (reason) parts.push(`دلیل: ${reason}`);
  if (user.banExpiry) {
    parts.push(`پایان مسدودی: ${formatBanDate(user.banExpiry)}`);
  } else {
    parts.push("مدت مسدودی: نامحدود");
  }
  return parts.join(" ");
};

export const normalizeBanExpiryDate = (value: Date | null | undefined) => {
  if (value == null) return value ?? null;
  return getBanExpiryEnd(value);
};
