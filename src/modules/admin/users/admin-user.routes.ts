import { Router } from "express";

import { IMAGE_SIZES } from "@/common";
import { validate } from "@/core";
import uploadMiddleware from "@/core/middlewares/upload/upload.middleware";

import { AdminIntIdParamSchema } from "@modules/admin/shared.dto";
import { adminUserController } from "@modules/admin/users/admin-user.controller";
import {
  AdjustUserWalletBody,
  CreateUserBody,
  FindUsersQuery,
  SetUserWalletCreditLimitBody,
  SetUserWalletLockBody,
  UpdateUserBody,
} from "@modules/admin/users/admin-user.dto";

const router = Router();

const fileUpload = uploadMiddleware.fields(
  [{ name: "avatar", maxCount: 1, destination: "./public/avatars", sharp: { format: "webp", quality: 80, resize: IMAGE_SIZES.SMALL } }],
  { allowedExtensions: uploadMiddleware.getExtensionPreset("images"), strictValidation: false },
);

router.get("/", validate({ query: FindUsersQuery }), adminUserController.find);
router.get("/:id", validate({ params: AdminIntIdParamSchema }), adminUserController.findOne);
router.post("/", fileUpload, validate({ body: CreateUserBody }), adminUserController.create);
router.patch("/:id", fileUpload, validate({ params: AdminIntIdParamSchema, body: UpdateUserBody }), adminUserController.update);
router.post(
  "/:id/wallet/adjust",
  validate({ params: AdminIntIdParamSchema, body: AdjustUserWalletBody }),
  adminUserController.adjustWallet,
);
router.patch(
  "/:id/wallet/credit-limit",
  validate({ params: AdminIntIdParamSchema, body: SetUserWalletCreditLimitBody }),
  adminUserController.setWalletCreditLimit,
);
router.patch(
  "/:id/wallet/lock",
  validate({ params: AdminIntIdParamSchema, body: SetUserWalletLockBody }),
  adminUserController.setWalletLock,
);
router.post(
  "/:id/support-otp",
  validate({ params: AdminIntIdParamSchema }),
  adminUserController.createSupportOtp,
);
router.delete("/:id", validate({ params: AdminIntIdParamSchema }), adminUserController.remove);

export { router as adminUserRoutes };
