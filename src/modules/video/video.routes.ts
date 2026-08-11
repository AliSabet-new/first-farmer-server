import { Router, raw, type Request } from "express";

import { authMiddlewareInstance, validate } from "@/core";

import { videoControllerInstance } from "@modules/video/video.controller";
import {
  BulkDeleteVideosSchema,
  FinalizeVideoUploadSchema,
  InitVideoUploadSchema,
  ListVideosQuerySchema,
  VideoEmbedIdsQuerySchema,
  VideoPublicIdParamSchema,
} from "@modules/video/video.dto";

const router = Router();

// ─── TUS resumable-upload proxy (authorized by the per-upload token, NOT cookie) ─
// Raw body so we can stream the octet chunk straight to Arvan without disk I/O.
const tusChunkParser = raw({
  type: (req: Request) => {
    if (req.method !== "PATCH") return false;
    const contentType = String(req.headers["content-type"] ?? "").toLowerCase();
    return (
      contentType.includes("octet-stream") ||
      contentType.includes("offset+octet") ||
      contentType === ""
    );
  },
  limit: "24mb",
});

router.head("/tus/:token", videoControllerInstance.headChunk);
router.patch("/tus/:token", tusChunkParser, videoControllerInstance.patchChunk);

// ─── Arvan VOD webhook (public; configure in Arvan channel → point here) ─────
// e.g. https://<your-domain>/api/v1/videos/webhook
router.post("/webhook", videoControllerInstance.webhook);

// ─── Public feed (ready videos for the /videos page) ─────────────────────────
router.get("/feed", validate({ query: ListVideosQuerySchema }), videoControllerInstance.listFeed);
router.get("/feed/:publicId", validate({ params: VideoPublicIdParamSchema }), videoControllerInstance.getFeedVideo);

// ─── Public article/blog embeds (ready library videos, including unpublished) ─
router.get("/embed", validate({ query: VideoEmbedIdsQuerySchema }), videoControllerInstance.listEmbedVideos);
router.get(
  "/embed/:publicId",
  validate({ params: VideoPublicIdParamSchema }),
  videoControllerInstance.getEmbedVideo,
);

// ─── Authenticated management API ────────────────────────────────────────────
router.use(authMiddlewareInstance.authenticate);

router.post("/init", validate({ body: InitVideoUploadSchema }), videoControllerInstance.initUpload);
router.get("/mine", validate({ query: ListVideosQuerySchema }), videoControllerInstance.listMine);
router.post(
  "/finalize/:publicId",
  validate({ params: VideoPublicIdParamSchema, body: FinalizeVideoUploadSchema }),
  videoControllerInstance.finalizeUpload,
);
router.get(
  "/:publicId/status",
  validate({ params: VideoPublicIdParamSchema }),
  videoControllerInstance.getStatus,
);
router.post("/bulk-delete", validate({ body: BulkDeleteVideosSchema }), videoControllerInstance.bulkRemove);
router.delete(
  "/:publicId",
  validate({ params: VideoPublicIdParamSchema }),
  videoControllerInstance.remove,
);

export { router as videoRoutes };
