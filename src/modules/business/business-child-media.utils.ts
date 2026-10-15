import { parseStringArray } from "@/common";
import type { inputsBusinessProfiles, productBusinessProfiles } from "@/config";
import { videoServiceInstance } from "@modules/video";

type ChildRow =
  | typeof productBusinessProfiles.$inferSelect
  | typeof inputsBusinessProfiles.$inferSelect;

export function toStoredPublicPath(raw?: string | null): string | null {
  if (!raw?.trim()) return null;
  let path = raw.trim().replace(/\\/g, "/").replace(/^\.\//, "").replace(/^\/+/, "");
  const publicIdx = path.indexOf("public/");
  if (publicIdx >= 0) path = path.slice(publicIdx);
  if (!path.startsWith("public/")) path = `public/${path}`;
  return path;
}

export function toPublicUrl(raw?: string | null): string | null {
  const stored = toStoredPublicPath(raw);
  return stored ? `/${stored}` : null;
}

export function normalizeGalleryPaths(raw: unknown): string[] {
  return parseStringArray(raw)
    .map((path) => toStoredPublicPath(path))
    .filter((path): path is string => Boolean(path));
}

export async function serializeChildMedia(child: {
  logoPath?: string | null;
  coverPath?: string | null;
  galleryPaths?: unknown;
  videoPublicId?: string | null;
}) {
  const galleryPaths = normalizeGalleryPaths(child.galleryPaths);
  const logoPath = toStoredPublicPath(child.logoPath);
  const coverPath = toStoredPublicPath(child.coverPath);
  const gallery = galleryPaths.map((path) => ({
    path,
    url: toPublicUrl(path)!,
  }));
  const video = await videoServiceInstance.getOptionalByPublicId(child.videoPublicId);

  return {
    logoPath,
    coverPath,
    logoUrl: toPublicUrl(logoPath),
    galleryPaths,
    videoPublicId: child.videoPublicId ?? null,
    media: {
      logoUrl: toPublicUrl(logoPath),
      coverUrl: toPublicUrl(coverPath),
      gallery,
      galleryUrls: gallery.map((item) => item.url),
      videoPublicId: video?.publicId ?? null,
      video,
    },
  };
}

export function childMediaColumnsFromApplication(application: {
  logoPath?: string | null;
  coverPath?: string | null;
  galleryPaths?: unknown;
  videoPublicId?: string | null;
}) {
  return {
    logoPath: toStoredPublicPath(application.logoPath),
    coverPath: toStoredPublicPath(application.coverPath),
    galleryPaths: normalizeGalleryPaths(application.galleryPaths),
    videoPublicId: application.videoPublicId ?? null,
  };
}
