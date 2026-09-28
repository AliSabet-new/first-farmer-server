import uploadMiddleware from "@/core/middlewares/upload/upload.middleware";

const LANDING_BANNER_DIRS = ["public/landing-banners", "public/landing-promo-banners", "public/landing-popups"] as const;

export const normalizeLandingBannerImagePath = (value: string): string =>
  value.replace(/^\.\//, "").replace(/\\/g, "/").replace(/^\/+/, "");

/** Only local uploaded banner paths — skip absolute/CDN/sample URLs. */
export const isManagedLandingBannerImagePath = (value: string | null | undefined): value is string => {
  if (!value?.trim()) return false;

  let pathname = value.trim();
  try {
    if (/^https?:\/\//i.test(pathname)) {
      pathname = new URL(pathname).pathname;
    }
  } catch {
    return false;
  }

  const normalized = normalizeLandingBannerImagePath(pathname);
  if (normalized.includes("..")) return false;
  return LANDING_BANNER_DIRS.some((dir) => normalized.startsWith(`${dir}/`));
};

export const toLandingBannerImageFsPath = (storedPath: string): string => {
  const normalized = normalizeLandingBannerImagePath(storedPath);
  return `./${normalized}`;
};

export const deleteLandingBannerImageFile = (imagePath: string | null | undefined): void => {
  if (!isManagedLandingBannerImagePath(imagePath)) return;

  let stored = imagePath.trim();
  try {
    if (/^https?:\/\//i.test(stored)) {
      stored = new URL(stored).pathname;
    }
  } catch {
    return;
  }

  uploadMiddleware.deleteFile(toLandingBannerImageFsPath(stored));
};
