import { Router } from "express";

import { validate } from "@/core";

import { AdminIntIdParamSchema } from "@modules/admin/shared.dto";
import { adminClassifiedListingController } from "@modules/admin/classified-listings/admin-classified-listing.controller";
import {
  AdminClassifiedListQuery,
  AdminClassifiedUpdateBody,
} from "@modules/admin/classified-listings/admin-classified-listing.dto";

const router = Router();

router.get("/", validate({ query: AdminClassifiedListQuery }), adminClassifiedListingController.find);
router.get("/:id", validate({ params: AdminIntIdParamSchema }), adminClassifiedListingController.findOne);
router.patch(
  "/:id",
  validate({ params: AdminIntIdParamSchema, body: AdminClassifiedUpdateBody }),
  adminClassifiedListingController.update,
);
router.delete("/:id", validate({ params: AdminIntIdParamSchema }), adminClassifiedListingController.remove);

export { router as adminClassifiedListingRoutes };
