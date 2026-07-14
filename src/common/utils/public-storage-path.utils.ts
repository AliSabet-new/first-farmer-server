/** Normalize a multer/local filesystem path to a web-facing `/public/...` URL path. */
export const toPublicStoragePath = (raw?: string | null): string | null => {
  if (!raw?.trim()) return null;

  let path = raw.trim().replace(/\\/g, "/").replace(/^\.\//, "");

  const publicIdx = path.indexOf("public/");
  if (publicIdx >= 0) {
    path = path.slice(publicIdx);
  }

  if (!path.startsWith("/")) path = `/${path}`;
  return path;
};

export const withDocumentUrls = <T extends { path?: string | null; url?: string | null }>(
  documents: T[] | null | undefined,
): Array<T & { url: string | null }> => {
  if (!Array.isArray(documents)) return [];
  return documents.map((doc) => ({
    ...doc,
    url: doc.url ?? toPublicStoragePath(doc.path) ?? null,
  }));
};
