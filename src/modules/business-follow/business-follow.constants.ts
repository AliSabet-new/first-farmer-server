import { alias } from "drizzle-orm/mysql-core";

import { businessFollows, businessProfiles, users } from "@/config";

export const BUSINESS_FOLLOW_ACTIVE_STATUS = "FOLLOWING" as const;

export const businessFollowPeer = alias(users, "business_follow_peer");

export const BUSINESS_FOLLOW_ROW_SELECT = {
  id: businessFollows.id,
  followerId: businessFollows.followerId,
  businessId: businessFollows.businessId,
  status: businessFollows.status,
  createdAt: businessFollows.createdAt,
  updatedAt: businessFollows.updatedAt,
};

export const BUSINESS_FOLLOW_PEER_SELECT = {
  id: businessFollowPeer.id,
  firstName: businessFollowPeer.firstName,
  lastName: businessFollowPeer.lastName,
  avatar: businessFollowPeer.avatar,
  isVerified: businessFollowPeer.isVerified,
  responseStatus: businessFollowPeer.responseStatus,
};

export const BUSINESS_FOLLOW_BUSINESS_SELECT = {
  id: businessProfiles.id,
  name: businessProfiles.name,
  slug: businessProfiles.slug,
  kind: businessProfiles.kind,
  logoPath: businessProfiles.logoPath,
  coverPath: businessProfiles.coverPath,
  status: businessProfiles.status,
  trustLevel: businessProfiles.trustLevel,
  cityId: businessProfiles.cityId,
  provinceId: businessProfiles.provinceId,
  ownerUserId: businessProfiles.ownerUserId,
};
