import { Router } from "express";

import { validate } from "@/core";

import { adminPlatformSettingsController } from "@modules/admin/platform-settings/admin-platform-settings.controller";
import {
  adminLandingBannerController,
  adminLandingBannerImageUpload,
} from "@modules/admin/platform-settings/admin-landing-banner.controller";
import {
  adminLandingPromoBannerController,
  adminLandingPromoBannerImageUpload,
} from "@modules/admin/platform-settings/admin-landing-promo-banner.controller";
import {
  adminLandingMapPromoController,
  adminLandingMapPromoImageUpload,
} from "@modules/admin/platform-settings/admin-landing-map-promo.controller";
import {
  adminLandingAboutController,
  adminLandingAboutImageUpload,
} from "@modules/admin/platform-settings/admin-landing-about.controller";
import { adminPromotionFeesController } from "@modules/admin/platform-settings/admin-promotion-fees.controller";
import {
  AdminLandingBannerBodySchema,
  AdminLandingBannerItemIdParamSchema,
  AdminLandingAboutBodySchema,
  AdminLandingMapPromoBodySchema,
  AdminLandingPromoBannerBodySchema,
  AdminPlatformSettingKeyParamSchema,
} from "@modules/admin/platform-settings/admin-platform-settings.dto";
import { PromotionFeesSettingsPartialSchema } from "@modules/platform-settings/platform-settings.registry";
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

const promoBannerRouter = Router();

promoBannerRouter.get("/", adminLandingPromoBannerController.list);
promoBannerRouter.post(
  "/",
  adminLandingPromoBannerImageUpload,
  validate({ body: AdminLandingPromoBannerBodySchema }),
  adminLandingPromoBannerController.create,
);
promoBannerRouter.patch(
  "/:itemId",
  adminLandingPromoBannerImageUpload,
  validate({ params: AdminLandingBannerItemIdParamSchema, body: AdminLandingPromoBannerBodySchema }),
  adminLandingPromoBannerController.update,
);
promoBannerRouter.delete(
  "/:itemId",
  validate({ params: AdminLandingBannerItemIdParamSchema }),
  adminLandingPromoBannerController.remove,
);

router.use("/landing-promo-banners", promoBannerRouter);

const mapPromoRouter = Router();

mapPromoRouter.get("/", adminLandingMapPromoController.get);
mapPromoRouter.patch(
  "/",
  adminLandingMapPromoImageUpload,
  validate({ body: AdminLandingMapPromoBodySchema }),
  adminLandingMapPromoController.update,
);

router.use("/landing-map-promo", mapPromoRouter);

const aboutRouter = Router();

aboutRouter.get("/", adminLandingAboutController.get);
aboutRouter.patch(
  "/",
  adminLandingAboutImageUpload,
  validate({ body: AdminLandingAboutBodySchema }),
  adminLandingAboutController.update,
);

router.use("/landing-about", aboutRouter);

const promotionFeesRouter = Router();

promotionFeesRouter.get("/", adminPromotionFeesController.get);
promotionFeesRouter.patch(
  "/",
  validate({ body: PromotionFeesSettingsPartialSchema }),
  adminPromotionFeesController.update,
);

router.use("/promotion-fees", promotionFeesRouter);

router.get("/", adminPlatformSettingsController.list);
router.get("/:key", validate({ params: AdminPlatformSettingKeyParamSchema }), adminPlatformSettingsController.findOne);
router.patch(
  "/:key",
  validate({ params: AdminPlatformSettingKeyParamSchema }),
  validateAdminPlatformSettingUpdate,
  adminPlatformSettingsController.update,
);

export { router as adminPlatformSettingsRoutes };
