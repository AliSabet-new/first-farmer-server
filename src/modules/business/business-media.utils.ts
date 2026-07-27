import { parseStringArray } from "@/common";
import { toPublicStoragePath } from "@/common/utils/public-storage-path.utils";
import type { PublicVideo } from "@modules/video/video.service";

export type BusinessGalleryItem = {
  path: string;
  url: string;
};

/** Normalized media payload for public / owned business profiles. */
export const buildBusinessMedia = (input: {
  logoPath?: string | null;
  coverPath?: string | null;
  galleryPaths?: unknown;
  ownerAvatar?: string | null;
  video?: PublicVideo | null;
}) => {
  const gallery = parseStringArray(input.galleryPaths)
    .map((path) => {
      const url = toPublicStoragePath(path) ?? path;
      return url ? { path, url } : null;
    })
    .filter((item): item is BusinessGalleryItem => Boolean(item));

  const logoUrl = toPublicStoragePath(input.logoPath) ?? input.logoPath ?? null;
  const coverUrl = toPublicStoragePath(input.coverPath) ?? input.coverPath ?? null;
  const ownerAvatarUrl = toPublicStoragePath(input.ownerAvatar) ?? input.ownerAvatar ?? null;

  return {
    logoUrl,
    coverUrl,
    /** Prefer business logo, fall back to owner avatar for list cards. */
    displayLogoUrl: logoUrl || ownerAvatarUrl,
    ownerAvatarUrl,
    gallery,
    galleryUrls: gallery.map((item) => item.url),
    video: input.video ?? null,
    videoPublicId: input.video?.publicId ?? null,
    hasVideo: Boolean(input.video),
    imageCount: gallery.length + (coverUrl ? 1 : 0) + (logoUrl ? 1 : 0),
  };
};
