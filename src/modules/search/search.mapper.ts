type SearchLocationRef = { name: string };

type SearchFileRef = { title: string; address: string };

type PackedListing = {
  id: number;
  title: string;
  price: string | number | null;
  discount?: string | number | null;
  promotionDiscountPercent?: string | number | null;
  coverImage?: string | null;
  provinceName?: string | null;
  cityName?: string | null;
  locationLabel?: string | null;
  publishedAt?: Date | string | null;
};

const toOffPercentage = (row: PackedListing) => {
  const raw = row.promotionDiscountPercent ?? row.discount ?? null;
  if (raw == null || raw === "" || raw === "0") return null;

  const value = typeof raw === "string" ? Number.parseFloat(raw) : raw;
  return Number.isFinite(value) && value > 0 ? value : null;
};

const toPublishedAt = (value: PackedListing["publishedAt"]) => {
  if (!value) return null;
  return value instanceof Date ? value.toISOString() : String(value);
};

const toSearchFiles = (coverImage: string | null | undefined, title: string): SearchFileRef[] => {
  if (!coverImage?.trim()) return [];

  return [{ title, address: coverImage }];
};

export const mapClassifiedToSearchAd = (row: PackedListing) => ({
  id: row.id,
  title: row.title,
  price: row.price,
  off_percentage: toOffPercentage(row),
  files: toSearchFiles(row.coverImage, "advertisement_images"),
  province: row.provinceName ? ({ name: row.provinceName } satisfies SearchLocationRef) : undefined,
  city: row.cityName ? ({ name: row.cityName } satisfies SearchLocationRef) : undefined,
  formatted_address: row.locationLabel ?? null,
  published_at: toPublishedAt(row.publishedAt),
});

export const mapOwnerProductToSearchProperty = (row: PackedListing) => ({
  id: row.id,
  name: row.title,
  user_defined_category: row.price,
  files: toSearchFiles(row.coverImage, "property_images"),
  province: row.provinceName ? ({ name: row.provinceName } satisfies SearchLocationRef) : undefined,
  city: row.cityName ? ({ name: row.cityName } satisfies SearchLocationRef) : undefined,
  published_at: toPublishedAt(row.publishedAt),
});
