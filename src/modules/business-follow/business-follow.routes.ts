import { Router } from "express";

import { authMiddlewareInstance, validate } from "@/core";

import { businessFollowControllerInstance } from "@modules/business-follow/business-follow.controller";
import {
  BusinessFollowBodySchema,
  BusinessFollowCheckQuerySchema,
  BusinessFollowFollowersListQuerySchema,
  BusinessFollowFollowingListQuerySchema,
} from "@modules/business-follow/business-follow.dto";

const router = Router();

router.use(authMiddlewareInstance.authenticate);

router.get(
  "/check",
  validate({ query: BusinessFollowCheckQuerySchema }),
  businessFollowControllerInstance.check,
);
router.get(
  "/following",
  validate({ query: BusinessFollowFollowingListQuerySchema }),
  businessFollowControllerInstance.listFollowing,
);
router.get(
  "/followers",
  validate({ query: BusinessFollowFollowersListQuerySchema }),
  businessFollowControllerInstance.listFollowers,
);
router.post("/", validate({ body: BusinessFollowBodySchema }), businessFollowControllerInstance.follow);
router.delete("/", validate({ body: BusinessFollowBodySchema }), businessFollowControllerInstance.unfollow);

export { router as businessFollowRoutes };
