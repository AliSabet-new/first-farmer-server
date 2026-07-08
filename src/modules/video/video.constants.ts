/** Socket.IO events pushed to a video owner as conversion progresses. */
export const VIDEO_WS_EVENTS = {
  READY: "video:ready",
  FAILED: "video:failed",
} as const;

/** Chunk size (bytes) advertised to the client for resumable uploads.
 * Kept under the proxy's raw-body limit (24mb) to allow one chunk per request. */
export const VIDEO_UPLOAD_CHUNK_SIZE = 16 * 1024 * 1024;
