import { Router } from "express";

import { validate } from "@/core";

import { AdminIntIdParamSchema } from "@modules/admin/shared.dto";
import { adminTagController } from "@modules/admin/tags/admin-tag.controller";
import {
  AdminTagCreateBody,
  AdminTagListQuery,
  AdminTagUpdateBody,
} from "@modules/admin/tags/admin-tag.dto";

const router = Router();

router.get("/", validate({ query: AdminTagListQuery }), adminTagController.find);
router.get("/:id", validate({ params: AdminIntIdParamSchema }), adminTagController.findOne);
router.post("/", validate({ body: AdminTagCreateBody }), adminTagController.create);
router.patch(
  "/:id",
  validate({ params: AdminIntIdParamSchema, body: AdminTagUpdateBody }),
  adminTagController.update,
);
router.delete("/:id", validate({ params: AdminIntIdParamSchema }), adminTagController.remove);

export { router as adminTagRoutes };
