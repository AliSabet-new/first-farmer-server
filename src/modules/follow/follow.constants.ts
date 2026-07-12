import { alias } from "drizzle-orm/mysql-core";

import { follows, users } from "@/config";

export const FOLLOW_ACTIVE_STATUS = "FOLLOWING" as const;

export const followPeer = alias(users, "follow_peer");

export const FOLLOW_ROW_SELECT = {
  id: follows.id,
  followerId: follows.followerId,
  followingId: follows.followingId,
  status: follows.status,
  createdAt: follows.createdAt,
  updatedAt: follows.updatedAt,
};

export const FOLLOW_PEER_SELECT = {
  id: followPeer.id,
  firstName: followPeer.firstName,
  lastName: followPeer.lastName,
  avatar: followPeer.avatar,
  isVerified: followPeer.isVerified,
  responseStatus: followPeer.responseStatus,
};
