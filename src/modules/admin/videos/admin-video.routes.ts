import { Router } from "express";

import { validate } from "@/core";

import { videoControllerInstance } from "@modules/video";
import {
  BulkDeleteVideosSchema,
  FinalizeVideoUploadSchema,
  InitVideoUploadSchema,
  ListVideosQuerySchema,
  UpdateVideoMetadataSchema,
  VideoPublicIdParamSchema,
} from "@modules/video/video.dto";

// Auth + ADMIN authorization are applied by the parent admin router.
const router = Router();

router.get("/", validate({ query: ListVideosQuerySchema }), videoControllerInstance.listAll);
router.post("/init", validate({ body: InitVideoUploadSchema }), videoControllerInstance.adminInitUpload);
router.post("/bulk-delete", validate({ body: BulkDeleteVideosSchema }), videoControllerInstance.bulkRemove);
router.post(
  "/finalize/:publicId",
  validate({ params: VideoPublicIdParamSchema, body: FinalizeVideoUploadSchema }),
  videoControllerInstance.adminFinalizeUpload,
);
router.get(
  "/:publicId/status",
  validate({ params: VideoPublicIdParamSchema }),
  videoControllerInstance.adminGetStatus,
);
router.get(
  "/:publicId/download",
  validate({ params: VideoPublicIdParamSchema }),
  videoControllerInstance.adminDownload,
);
router.patch(
  "/:publicId",
  validate({ params: VideoPublicIdParamSchema, body: UpdateVideoMetadataSchema }),
  videoControllerInstance.adminUpdateMetadata,
);
router.delete("/:publicId", validate({ params: VideoPublicIdParamSchema }), videoControllerInstance.remove);

export { router as adminVideoRoutes };
