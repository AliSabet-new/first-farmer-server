import { Router } from "express";

import { validate } from "@/core";

import { AdminIntIdParamSchema } from "@modules/admin/shared.dto";
import { adminOwnerProductController } from "@modules/admin/owner-products/admin-owner-product.controller";
import {
  AdminOwnerProductListQuery,
  AdminOwnerProductUpdateBody,
} from "@modules/admin/owner-products/admin-owner-product.dto";

const router = Router();

router.get("/", validate({ query: AdminOwnerProductListQuery }), adminOwnerProductController.find);
router.get("/:id", validate({ params: AdminIntIdParamSchema }), adminOwnerProductController.findOne);
router.patch(
  "/:id",
  validate({ params: AdminIntIdParamSchema, body: AdminOwnerProductUpdateBody }),
  adminOwnerProductController.update,
);
router.delete("/:id", validate({ params: AdminIntIdParamSchema }), adminOwnerProductController.remove);

export { router as adminOwnerProductRoutes };
