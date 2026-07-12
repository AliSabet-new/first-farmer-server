import { Router } from "express";

import { IMAGE_SIZES } from "@/common";

import { validate, authMiddlewareInstance } from "@/core";
import uploadMiddleware from "@/core/middlewares/upload/upload.middleware";

import { userControllerInstance } from "@modules/user/user.controller";
import { UserProfileQuerySchema, UserUpdateSchema } from "@modules/user/user.dto";
import { PublicUserParamsSchema } from "@modules/follow/follow.dto";

const router = Router();

router.get(
  "/profile",
  authMiddlewareInstance.authenticate,
  validate({ query: UserProfileQuerySchema }),
  userControllerInstance.profile,
);

router.get(
  "/:userId/public",
  authMiddlewareInstance.optionalAuth,
  validate({ params: PublicUserParamsSchema }),
  userControllerInstance.publicProfile,
);

router.patch(
  "/profile",
  authMiddlewareInstance.authenticate,
  uploadMiddleware.single(
    "avatar",
    {
      destination: "./public/avatars",
    },
    {
      format: "webp",
      quality: 70,
      resize: IMAGE_SIZES.SMALL,
    },
  ),
  validate({ body: UserUpdateSchema }),
  userControllerInstance.update,
);

export { router as userRoutes };
