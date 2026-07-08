import { Router } from "express";

import { validate } from "@/core";

import { videoControllerInstance } from "@modules/video";
import {
  BulkDeleteVideosSchema,
  ListVideosQuerySchema,
  VideoPublicIdParamSchema,
} from "@modules/video/video.dto";

// Auth + ADMIN authorization are applied by the parent admin router.
const router = Router();

router.get("/", validate({ query: ListVideosQuerySchema }), videoControllerInstance.listAll);
router.post("/bulk-delete", validate({ body: BulkDeleteVideosSchema }), videoControllerInstance.bulkRemove);
router.delete("/:publicId", validate({ params: VideoPublicIdParamSchema }), videoControllerInstance.remove);

export { router as adminVideoRoutes };
