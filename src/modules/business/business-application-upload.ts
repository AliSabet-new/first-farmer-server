import type { NextFunction, Request, Response } from "express";

import { fileHelpers, IMAGE_SIZES } from "@/common";
import uploadMiddleware from "@/core/middlewares/upload/upload.middleware";

export const businessApplicationMediaUpload = uploadMiddleware.fields(
  [
    { name: "logo", maxCount: 1 },
    { name: "cover", maxCount: 1 },
    { name: "gallery", maxCount: 12 },
  ],
  {
    destination: "./public/business-apply",
    allowedExtensions: uploadMiddleware.getExtensionPreset("images"),
  },
  { format: "webp", quality: 82, resize: IMAGE_SIZES.LARGE },
);

const JSON_KEYS = ["kindPayload", "galleryPaths"] as const;
const EMPTY_TO_NULL_KEYS = [
  "whatsappPhone",
  "websiteUrl",
  "instagramUrl",
  "telegramUrl",
  "description",
  "address",
  "logoPath",
  "coverPath",
] as const;

export const hydrateBusinessApplicationBody = (req: Request, _res: Response, next: NextFunction) => {
  const body = req.body as Record<string, unknown> | undefined;
  if (!body) {
    next();
    return;
  }

  for (const key of JSON_KEYS) {
    const value = body[key];
    if (typeof value !== "string") continue;
    const trimmed = value.trim();
    if (!trimmed) {
      delete body[key];
      continue;
    }
    try {
      body[key] = JSON.parse(trimmed);
    } catch {
      // leave as string; zod reports the error
    }
  }

  for (const key of EMPTY_TO_NULL_KEYS) {
    if (body[key] === "") body[key] = null;
  }
  if (body.videoPublicId === "" || body.videoPublicId == null) {
    delete body.videoPublicId;
  }

  const logo = fileHelpers.getFilesByField(req, "logo")[0];
  const cover = fileHelpers.getFilesByField(req, "cover")[0];
  const gallery = fileHelpers.getFilesByField(req, "gallery").map((file) => file.path);
  if (logo?.path) body.logoPath = logo.path;
  if (cover?.path) body.coverPath = cover.path;
  const kept = Array.isArray(body.galleryPaths) ? (body.galleryPaths as string[]) : [];
  if (gallery.length > 0) body.galleryPaths = [...kept, ...gallery];

  next();
};
