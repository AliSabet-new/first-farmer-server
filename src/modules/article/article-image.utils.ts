import uploadMiddleware from "@/core/middlewares/upload/upload.middleware";
import { and, eq, isNull, like, ne, or } from "drizzle-orm";

import { articles } from "@/config";
import type { DBService } from "@/core";

export const ARTICLE_IMAGE_DIR = "public/articles";

export const normalizeArticleImagePath = (value: string): string =>
  value.replace(/^\.\//, "").replace(/\\/g, "/").replace(/^\/+/, "");

export const isArticleImagePath = (value: string | null | undefined): value is string => {
  if (!value?.trim()) return false;
  const normalized = normalizeArticleImagePath(value);
  return normalized.startsWith(`${ARTICLE_IMAGE_DIR}/`) && !normalized.includes("..");
};

export const toArticleImageFsPath = (storedPath: string): string => {
  const normalized = normalizeArticleImagePath(storedPath);
  return `./${normalized}`;
};

const storagePathFromSrc = (src: string): string | null => {
  const trimmed = src.trim();
  if (!trimmed || trimmed.startsWith("data:")) return null;

  try {
    const url = new URL(trimmed);
    const pathname = normalizeArticleImagePath(url.pathname.replace(/^\/+/, ""));
    return isArticleImagePath(pathname) ? pathname : null;
  } catch {
    const normalized = normalizeArticleImagePath(trimmed);
    return isArticleImagePath(normalized) ? normalized : null;
  }
};

export const extractArticleBodyImagePaths = (html: string | null | undefined): string[] => {
  if (!html) return [];

  const paths = new Set<string>();

  for (const match of html.matchAll(/<img\b[^>]*>/gi)) {
    const tag = match[0];
    const dataPath = tag.match(/data-storage-path=(["'])(.*?)\1/i)?.[2];
    if (dataPath && isArticleImagePath(dataPath)) {
      paths.add(normalizeArticleImagePath(dataPath));
    }

    const src = tag.match(/\bsrc=(["'])(.*?)\1/i)?.[2];
    if (src) {
      const path = storagePathFromSrc(src);
      if (path) paths.add(path);
    }
  }

  return [...paths];
};

export const collectArticleImagePaths = (
  body: string | null | undefined,
  coverImagePath: string | null | undefined,
): string[] => {
  const paths = new Set<string>(extractArticleBodyImagePaths(body));

  if (coverImagePath && isArticleImagePath(coverImagePath)) {
    paths.add(normalizeArticleImagePath(coverImagePath));
  }

  return [...paths];
};

export const diffRemovedArticleImagePaths = (previous: string[], next: string[]): string[] => {
  const nextSet = new Set(next.map(normalizeArticleImagePath));
  return previous.filter((path) => !nextSet.has(normalizeArticleImagePath(path)));
};

export const deleteArticleImageFiles = (paths: string[]): void => {
  const unique = [...new Set(paths.map(normalizeArticleImagePath).filter(isArticleImagePath))];
  unique.forEach((storedPath) => {
    uploadMiddleware.deleteFile(toArticleImageFsPath(storedPath));
  });
};

export const normalizeUploadedArticleImagePath = (filePath: string): string =>
  normalizeArticleImagePath(filePath);

export const isArticleImageReferenced = async (
  db: DBService,
  imagePath: string,
  excludeArticleId?: number,
) => {
  const normalized = normalizeArticleImagePath(imagePath);

  const coverMatches = await db.instance
    .select({ id: articles.id })
    .from(articles)
    .where(
      and(
        isNull(articles.deletedAt),
        eq(articles.coverImagePath, normalized),
        excludeArticleId ? ne(articles.id, excludeArticleId) : undefined,
      ),
    )
    .limit(1);

  if (coverMatches.length > 0) return true;

  const bodyMatches = await db.instance
    .select({ id: articles.id })
    .from(articles)
    .where(
      and(
        isNull(articles.deletedAt),
        or(
          like(articles.body, `%${normalized}%`),
          like(articles.body, `%data-storage-path="${normalized}"%`),
          like(articles.body, `%data-storage-path='${normalized}'%`),
        ),
        excludeArticleId ? ne(articles.id, excludeArticleId) : undefined,
      ),
    )
    .limit(1);

  return bodyMatches.length > 0;
};

export const cleanupRemovedArticleImages = async (
  db: DBService,
  articleId: number,
  previousPaths: string[],
  nextPaths: string[],
) => {
  const removed = diffRemovedArticleImagePaths(previousPaths, nextPaths);
  await cleanupDeletedArticleImages(db, articleId, removed);
};

export const cleanupDeletedArticleImages = async (
  db: DBService,
  articleId: number,
  imagePaths: string[],
) => {
  const deletable: string[] = [];

  for (const imagePath of imagePaths) {
    if (!(await isArticleImageReferenced(db, imagePath, articleId))) {
      deletable.push(imagePath);
    }
  }

  deleteArticleImageFiles(deletable);
};
