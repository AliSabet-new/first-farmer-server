import { Router } from "express";

import { ApiResponse, catchAsync } from "@/core";
import { validate } from "@/core";

import { PromotionStyleBadgeListQuery } from "@modules/promotion-style-badge/promotion-style-badge.dto";
import { promotionStyleBadgeServiceInstance } from "@modules/promotion-style-badge/promotion-style-badge.service";

const router = Router();

router.get(
  "/",
  validate({ query: PromotionStyleBadgeListQuery }),
  catchAsync(async (req, res) => {
    const query = req.validatedQuery as { activeOnly?: boolean };
    const data = await promotionStyleBadgeServiceInstance.list({
      activeOnly: query.activeOnly ?? true,
    });
    res.json(ApiResponse.success(data));
  }),
);

export { router as promotionStyleBadgeRoutes };
