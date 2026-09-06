import { AppError } from "@/core";
import {
  SERVICE_CATEGORIES,
  type ServiceCategory,
} from "@/config/schema/enums";
import {
  getServiceCategoryConfig,
  serviceCategoryBySlug,
  type ServiceCategoryConfig,
} from "@/config/schema/service-category.registry";
import { toStoredPublicPath } from "@modules/business/business-child-media.utils";

export function assertServiceCategory(value: unknown): ServiceCategory {
  if (typeof value !== "string" || !(SERVICE_CATEGORIES as readonly string[]).includes(value)) {
    throw new AppError("دسته خدمات نامعتبر است.", 400);
  }
  return value as ServiceCategory;
}

/** Accept registry id (DRONE) or URL slug (drone). */
export function resolveServiceCategoryParam(raw: string): ServiceCategoryConfig {
  const trimmed = raw.trim();
  if ((SERVICE_CATEGORIES as readonly string[]).includes(trimmed.toUpperCase())) {
    return getServiceCategoryConfig(trimmed.toUpperCase() as ServiceCategory);
  }
  const bySlug = serviceCategoryBySlug(trimmed);
  if (!bySlug) throw new AppError("دسته خدمات یافت نشد.", 404);
  return bySlug;
}

export function normalizeMediaPaths(paths: string[]): string[] {
  return paths
    .map((path) => toStoredPublicPath(path))
    .filter((path): path is string => Boolean(path));
}

export function toPublicMediaUrl(raw?: string | null): string | null {
  const stored = toStoredPublicPath(raw);
  return stored ? `/${stored}` : null;
}

export function parseModes(raw: unknown): string[] {
  if (Array.isArray(raw)) {
    return raw.map(String).filter(Boolean);
  }
  if (typeof raw === "string") {
    try {
      const parsed = JSON.parse(raw) as unknown;
      return Array.isArray(parsed) ? parsed.map(String) : [];
    } catch {
      return [];
    }
  }
  return [];
}

export function parseSpecialtyJson(raw: unknown): Record<string, unknown> {
  if (raw && typeof raw === "object" && !Array.isArray(raw)) {
    return raw as Record<string, unknown>;
  }
  if (typeof raw === "string") {
    try {
      const parsed = JSON.parse(raw) as unknown;
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>;
      }
    } catch {
      /* ignore */
    }
  }
  return {};
}
