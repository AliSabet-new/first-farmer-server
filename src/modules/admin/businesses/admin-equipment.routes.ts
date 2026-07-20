import { Router } from "express";

import { validate } from "@/core";

import { AdminIntIdParamSchema } from "@modules/admin/shared.dto";
import { adminBusinessController } from "@modules/admin/businesses/admin-business.controller";
import {
  AdminBusinessEquipmentBody,
  AdminBusinessListQuery,
} from "@modules/admin/businesses/admin-business.dto";

const router = Router();

router.get("/", validate({ query: AdminBusinessListQuery }), adminBusinessController.listEquipment);
router.patch(
  "/:id",
  validate({ params: AdminIntIdParamSchema, body: AdminBusinessEquipmentBody }),
  adminBusinessController.updateEquipmentById,
);
router.delete(
  "/:id",
  validate({ params: AdminIntIdParamSchema }),
  adminBusinessController.deleteEquipmentById,
);

export { router as adminEquipmentRoutes };
