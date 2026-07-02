import { Router } from "express";

import { validate } from "@/core";

import { adminPlatformSettingsController } from "@modules/admin/platform-settings/admin-platform-settings.controller";
import {
  adminLandingBannerController,
  adminLandingBannerImageUpload,
} from "@modules/admin/platform-settings/admin-landing-banner.controller";
import {
  AdminLandingBannerBodySchema,
  AdminLandingBannerItemIdParamSchema,
  AdminPlatformSettingKeyParamSchema,
} from "@modules/admin/platform-settings/admin-platform-settings.dto";
import { validateAdminPlatformSettingUpdate } from "@modules/admin/platform-settings/admin-platform-settings.validate";

const router = Router();

const bannerRouter = Router();

bannerRouter.get("/", adminLandingBannerController.list);
bannerRouter.post(
  "/",
  adminLandingBannerImageUpload,
  validate({ body: AdminLandingBannerBodySchema }),
  adminLandingBannerController.create,
);
bannerRouter.patch(
  "/:itemId",
  adminLandingBannerImageUpload,
  validate({ params: AdminLandingBannerItemIdParamSchema, body: AdminLandingBannerBodySchema }),
  adminLandingBannerController.update,
);
bannerRouter.delete(
  "/:itemId",
  validate({ params: AdminLandingBannerItemIdParamSchema }),
  adminLandingBannerController.remove,
);

router.use("/landing-banners", bannerRouter);

router.get("/", adminPlatformSettingsController.list);
router.get("/:key", validate({ params: AdminPlatformSettingKeyParamSchema }), adminPlatformSettingsController.findOne);
router.patch(
  "/:key",
  validate({ params: AdminPlatformSettingKeyParamSchema }),
  validateAdminPlatformSettingUpdate,
  adminPlatformSettingsController.update,
);

export { router as adminPlatformSettingsRoutes };
