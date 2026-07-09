import { Router } from "express";

import { validate } from "@/core";

import { AdminIntIdParamSchema } from "@modules/admin/shared.dto";
import {
  adminEventController,
  adminEventMediaUpload,
} from "@modules/admin/events/admin-event.controller";
import {
  AdminEventBody,
  AdminEventListQuery,
  AdminEventMediaIdParamSchema,
  AdminEventUpdateBody,
} from "@modules/admin/events/admin-event.dto";

const router = Router();

router.get("/", validate({ query: AdminEventListQuery }), adminEventController.find);
router.get("/:id", validate({ params: AdminIntIdParamSchema }), adminEventController.findOne);
router.post("/", adminEventMediaUpload, validate({ body: AdminEventBody }), adminEventController.create);
router.patch(
  "/:id",
  adminEventMediaUpload,
  validate({ params: AdminIntIdParamSchema, body: AdminEventUpdateBody }),
  adminEventController.update,
);
router.delete("/:id", validate({ params: AdminIntIdParamSchema }), adminEventController.remove);
router.post(
  "/:id/media",
  validate({ params: AdminIntIdParamSchema }),
  adminEventMediaUpload,
  adminEventController.addMedia,
);
router.delete(
  "/media/:mediaId",
  validate({ params: AdminEventMediaIdParamSchema }),
  adminEventController.removeMedia,
);

export { router as adminEventRoutes };
