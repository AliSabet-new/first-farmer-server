import { Router } from "express";

import { validate } from "@/core";

import { AdminIntIdParamSchema } from "@modules/admin/shared.dto";
import { adminReviewController } from "@modules/admin/reviews/admin-review.controller";
import { AdminReviewListQuery, AdminReviewUpdateBody } from "@modules/admin/reviews/admin-review.dto";

const router = Router();

router.get("/", validate({ query: AdminReviewListQuery }), adminReviewController.find);
router.get("/:id", validate({ params: AdminIntIdParamSchema }), adminReviewController.findOne);
router.patch(
  "/:id",
  validate({ params: AdminIntIdParamSchema, body: AdminReviewUpdateBody }),
  adminReviewController.update,
);
router.delete("/:id", validate({ params: AdminIntIdParamSchema }), adminReviewController.remove);

export { router as adminReviewRoutes };
