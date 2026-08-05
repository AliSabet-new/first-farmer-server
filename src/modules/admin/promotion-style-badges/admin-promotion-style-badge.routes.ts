import { Router } from "express";

import { validate } from "@/core";

import { AdminIntIdParamSchema } from "@modules/admin/shared.dto";
import { adminPromotionStyleBadgeController } from "@modules/admin/promotion-style-badges/admin-promotion-style-badge.controller";
import {
  AdminPromotionStyleBadgeCreateBody,
  AdminPromotionStyleBadgeUpdateBody,
} from "@modules/promotion-style-badge/promotion-style-badge.dto";

const router = Router();

router.get("/", adminPromotionStyleBadgeController.find);
router.get("/:id", validate({ params: AdminIntIdParamSchema }), adminPromotionStyleBadgeController.findOne);
router.post("/", validate({ body: AdminPromotionStyleBadgeCreateBody }), adminPromotionStyleBadgeController.create);
router.patch(
  "/:id",
  validate({ params: AdminIntIdParamSchema, body: AdminPromotionStyleBadgeUpdateBody }),
  adminPromotionStyleBadgeController.update,
);
router.delete("/:id", validate({ params: AdminIntIdParamSchema }), adminPromotionStyleBadgeController.remove);

export { router as adminPromotionStyleBadgeRoutes };
