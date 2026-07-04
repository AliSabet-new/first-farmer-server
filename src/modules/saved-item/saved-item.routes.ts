import { Router } from "express";

import { authMiddlewareInstance, validate } from "@/core";

import { savedItemControllerInstance } from "@modules/saved-item/saved-item.controller";
import {
  SaveEntityBodySchema,
  SavedItemCheckQuerySchema,
  SavedItemMineQuerySchema,
} from "@modules/saved-item/saved-item.dto";

const router = Router();

router.use(authMiddlewareInstance.authenticate);

router.get("/check", validate({ query: SavedItemCheckQuerySchema }), savedItemControllerInstance.check);
router.get("/mine", validate({ query: SavedItemMineQuerySchema }), savedItemControllerInstance.listMine);
router.post("/", validate({ body: SaveEntityBodySchema }), savedItemControllerInstance.save);
router.delete("/", validate({ body: SaveEntityBodySchema }), savedItemControllerInstance.unsave);

export { router as savedItemRoutes };
