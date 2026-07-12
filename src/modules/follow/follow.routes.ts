import { Router } from "express";

import { authMiddlewareInstance, validate } from "@/core";

import { followControllerInstance } from "@modules/follow/follow.controller";
import {
  FollowCheckQuerySchema,
  FollowListQuerySchema,
  FollowUserBodySchema,
} from "@modules/follow/follow.dto";

const router = Router();

router.use(authMiddlewareInstance.authenticate);

router.get("/check", validate({ query: FollowCheckQuerySchema }), followControllerInstance.check);
router.get(
  "/following",
  validate({ query: FollowListQuerySchema }),
  followControllerInstance.listFollowing,
);
router.get(
  "/followers",
  validate({ query: FollowListQuerySchema }),
  followControllerInstance.listFollowers,
);
router.post("/", validate({ body: FollowUserBodySchema }), followControllerInstance.follow);
router.delete("/", validate({ body: FollowUserBodySchema }), followControllerInstance.unfollow);

export { router as followRoutes };
