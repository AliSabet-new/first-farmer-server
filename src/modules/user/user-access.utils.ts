import { AppError } from "@/core/api/api-response";
import { ErrorDefinitions } from "@/common";
import { buildUserBanMessage, isUserBanActive, type UserBanFields } from "@modules/user/user-ban.utils";

export type UserAccessFields = UserBanFields & {
  status: string;
  deletedAt: Date | null;
};

export const assertUserCanAccess = (user: UserAccessFields) => {
  if (user.deletedAt != null) {
    throw new AppError(...ErrorDefinitions.Resource.Deleted);
  }

  if (isUserBanActive(user)) {
    throw new AppError(buildUserBanMessage(user), 403);
  }

  if (user.status !== "ACTIVE") {
    throw new AppError(...ErrorDefinitions.Auth.UserInactive);
  }
};
