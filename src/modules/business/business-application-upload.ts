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

/** Same media fields for approved business profile edits. */
export const businessProfileMediaUpload = uploadMiddleware.fields(
  [
    { name: "logo", maxCount: 1 },
    { name: "cover", maxCount: 1 },
    { name: "gallery", maxCount: 12 },
  ],
  {
    destination: "./public/business-profiles",
    allowedExtensions: uploadMiddleware.getExtensionPreset("images"),
  },
  { format: "webp", quality: 82, resize: IMAGE_SIZES.LARGE },
);

const JSON_KEYS = [
  "kindPayload",
  "galleryPaths",
  "coverageProvinceIds",
  "roles",
  "activityCategories",
  "transactionTypes",
  "cooperationTypes",
  "paymentTerms",
  "interestTags",
] as const;
const EMPTY_TO_NULL_KEYS = [
  "whatsappPhone",
  "supportPhone",
  "websiteUrl",
  "instagramUrl",
  "telegramUrl",
  "description",
  "address",
  "coverageNotes",
  "logoPath",
  "coverPath",
  "cityId",
  "yearsOfExperience",
] as const;

function hydrateJsonAndEmptyFields(body: Record<string, unknown>) {
  for (const key of JSON_KEYS) {
    const value = body[key];
    if (typeof value !== "string") continue;
    const trimmed = value.trim();
    if (!trimmed) {
      delete body[key];
      continue;
    }
    try {
      let parsed: unknown = JSON.parse(trimmed);
      if (typeof parsed === "string") {
        try {
          parsed = JSON.parse(parsed);
        } catch {
          /* keep first parse result */
        }
      }
      body[key] = parsed;
    } catch {
      // leave as string; zod reports the error
    }
  }

  for (const key of EMPTY_TO_NULL_KEYS) {
    if (body[key] === "") body[key] = null;
  }
  if (body.videoPublicId === "") {
    body.videoPublicId = null;
  } else if (body.videoPublicId == null) {
    delete body.videoPublicId;
  }
}

function attachUploadedMedia(req: Request, body: Record<string, unknown>) {
  const logo = fileHelpers.getFilesByField(req, "logo")[0];
  const cover = fileHelpers.getFilesByField(req, "cover")[0];
  const gallery = fileHelpers.getFilesByField(req, "gallery").map((file) => file.path);
  if (logo?.path) body.logoPath = logo.path;
  if (cover?.path) body.coverPath = cover.path;
  const kept = Array.isArray(body.galleryPaths) ? (body.galleryPaths as string[]) : [];
  if (gallery.length > 0 || body.galleryPaths !== undefined) {
    body.galleryPaths = [...kept, ...gallery];
  }
}

export const hydrateBusinessApplicationBody = (req: Request, _res: Response, next: NextFunction) => {
  const body = req.body as Record<string, unknown> | undefined;
  if (!body) {
    next();
    return;
  }

  hydrateJsonAndEmptyFields(body);
  attachUploadedMedia(req, body);
  next();
};

export const hydrateBusinessProfileBody = (req: Request, _res: Response, next: NextFunction) => {
  const body = req.body as Record<string, unknown> | undefined;
  if (!body) {
    next();
    return;
  }

  hydrateJsonAndEmptyFields(body);
  attachUploadedMedia(req, body);
  next();
};
