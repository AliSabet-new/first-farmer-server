import { Router } from "express";

import { validate } from "@/core";

import { tagControllerInstance } from "@modules/tag/tag.controller";
import { TagListQuerySchema } from "@modules/tag/tag.dto";

const router = Router();

router.get("/", validate({ query: TagListQuerySchema }), tagControllerInstance.listContent);

export { router as tagRoutes };
