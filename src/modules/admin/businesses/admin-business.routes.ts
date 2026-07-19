import { Router } from "express";

import { validate } from "@/core";

import { AdminIntIdParamSchema } from "@modules/admin/shared.dto";
import { adminBusinessController } from "@modules/admin/businesses/admin-business.controller";
import {
  AdminBusinessEquipmentBody,
  AdminBusinessEquipmentParamSchema,
  AdminBusinessListQuery,
  AdminBusinessStatusBody,
} from "@modules/admin/businesses/admin-business.dto";

const router = Router();

router.get("/", validate({ query: AdminBusinessListQuery }), adminBusinessController.find);
router.get("/:id", validate({ params: AdminIntIdParamSchema }), adminBusinessController.findOne);
router.patch(
  "/:id",
  validate({ params: AdminIntIdParamSchema, body: AdminBusinessStatusBody }),
  adminBusinessController.updateStatus,
);
router.patch(
  "/:id/equipment/:equipmentId",
  validate({ params: AdminBusinessEquipmentParamSchema, body: AdminBusinessEquipmentBody }),
  adminBusinessController.updateEquipment,
);
router.delete(
  "/:id/equipment/:equipmentId",
  validate({ params: AdminBusinessEquipmentParamSchema }),
  adminBusinessController.deleteEquipment,
);

export { router as adminBusinessRoutes };
