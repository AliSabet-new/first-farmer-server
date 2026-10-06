import { Router } from "express";

import { validate } from "@/core";
import { AdminIntIdParamSchema } from "@modules/admin/shared.dto";

import { adminBlockedPhoneController } from "@modules/admin/blocked-phones/admin-blocked-phone.controller";
import {
  AdminBlockedPhoneBody,
  AdminBlockedPhoneListQuery,
} from "@modules/admin/blocked-phones/admin-blocked-phone.dto";

const router = Router();

router.get("/", validate({ query: AdminBlockedPhoneListQuery }), adminBlockedPhoneController.list);
router.post("/", validate({ body: AdminBlockedPhoneBody }), adminBlockedPhoneController.create);
router.patch(
  "/:id",
  validate({ params: AdminIntIdParamSchema, body: AdminBlockedPhoneBody }),
  adminBlockedPhoneController.update,
);
router.delete("/:id", validate({ params: AdminIntIdParamSchema }), adminBlockedPhoneController.remove);

export { router as adminBlockedPhoneRoutes };
