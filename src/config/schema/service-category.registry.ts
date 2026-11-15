import {
  SERVICE_CATEGORIES,
  SERVICE_LOCATION_POLICIES,
  SERVICE_PRICING_BASES,
  type ServiceCategory,
  type ServiceLocationPolicy,
  type ServicePricingBasis,
} from "@/config/schema/enums";

export type ServiceBrowseMode = "map" | "list";

/**
 * Config-driven category metadata (not a DB table).
 * Adding a category = extend SERVICE_CATEGORIES enum + one row here.
 */
export type ServiceCategoryConfig = {
  id: ServiceCategory;
  slug: string;
  labelFa: string;
  locationPolicy: ServiceLocationPolicy;
  browseModes: ServiceBrowseMode[];
  defaultBrowse: ServiceBrowseMode;
  supportsBookingRequest: boolean;
  /** LIVE categories may write service_presence; others must 400. */
  supportsLivePresence: boolean;
  pricingBases: ServicePricingBasis[];
  specialtySchemaId: string;
};

const ALL_PRICING = [...SERVICE_PRICING_BASES] as ServicePricingBasis[];

export const SERVICE_CATEGORY_REGISTRY: Record<ServiceCategory, ServiceCategoryConfig> = {
  DRONE: {
    id: "DRONE",
    slug: "drone",
    labelFa: "پهپاد / سم‌پاشی هوایی",
    locationPolicy: "LIVE",
    browseModes: ["map", "list"],
    defaultBrowse: "map",
    supportsBookingRequest: true,
    supportsLivePresence: true,
    pricingBases: ["PER_HECTARE", "PER_HOUR", "PER_JOB", "FIXED"],
    specialtySchemaId: "drone_v1",
  },
  COMBINE: {
    id: "COMBINE",
    slug: "combine",
    labelFa: "کمباین",
    locationPolicy: "LIVE",
    browseModes: ["map", "list"],
    defaultBrowse: "map",
    supportsBookingRequest: true,
    supportsLivePresence: true,
    pricingBases: ["PER_HECTARE", "PER_HOUR", "PER_DAY", "PER_JOB"],
    specialtySchemaId: "combine_v1",
  },
  TRACTOR_SERVICE: {
    id: "TRACTOR_SERVICE",
    slug: "tractor-service",
    labelFa: "تراکتور خدماتی",
    locationPolicy: "LIVE",
    browseModes: ["map", "list"],
    defaultBrowse: "map",
    supportsBookingRequest: true,
    supportsLivePresence: true,
    pricingBases: ["PER_HOUR", "PER_HECTARE", "PER_DAY", "PER_JOB"],
    specialtySchemaId: "tractor_service_v1",
  },
  FIELD_LABOR: {
    id: "FIELD_LABOR",
    slug: "field-labor",
    labelFa: "کارگر و تیم مزرعه",
    locationPolicy: "STATIC",
    browseModes: ["list", "map"],
    defaultBrowse: "list",
    supportsBookingRequest: true,
    supportsLivePresence: false,
    pricingBases: ["PER_DAY", "PER_HOUR", "PER_JOB", "FIXED"],
    specialtySchemaId: "field_labor_v1",
  },
  LAB: {
    id: "LAB",
    slug: "lab",
    labelFa: "آزمایشگاه",
    locationPolicy: "STATIC",
    browseModes: ["list", "map"],
    defaultBrowse: "list",
    supportsBookingRequest: true,
    supportsLivePresence: false,
    pricingBases: ["PER_JOB", "FIXED"],
    specialtySchemaId: "lab_v1",
  },
  GREENHOUSE: {
    id: "GREENHOUSE",
    slug: "greenhouse",
    labelFa: "خدمات گلخانه",
    locationPolicy: "STATIC",
    browseModes: ["list", "map"],
    defaultBrowse: "list",
    supportsBookingRequest: true,
    supportsLivePresence: false,
    pricingBases: ["PER_JOB", "FIXED", "PER_DAY"],
    specialtySchemaId: "greenhouse_v1",
  },
  VET_CLINIC: {
    id: "VET_CLINIC",
    slug: "vet-clinic",
    labelFa: "کلینیک دام",
    locationPolicy: "STATIC",
    browseModes: ["list", "map"],
    defaultBrowse: "list",
    supportsBookingRequest: true,
    supportsLivePresence: false,
    pricingBases: ["PER_JOB", "FIXED", "PER_HOUR"],
    specialtySchemaId: "vet_clinic_v1",
  },
  CONSULTING: {
    id: "CONSULTING",
    slug: "consulting",
    labelFa: "مشاوره و کارشناسی",
    locationPolicy: "NONE",
    browseModes: ["list"],
    defaultBrowse: "list",
    supportsBookingRequest: true,
    supportsLivePresence: false,
    pricingBases: ["PER_HOUR", "PER_JOB", "FIXED"],
    specialtySchemaId: "consulting_v1",
  },
  TRANSPORT: {
    id: "TRANSPORT",
    slug: "transport",
    labelFa: "حمل محصول",
    locationPolicy: "LIVE",
    browseModes: ["map", "list"],
    defaultBrowse: "map",
    supportsBookingRequest: true,
    supportsLivePresence: true,
    pricingBases: ["PER_JOB", "FIXED", "PER_DAY"],
    specialtySchemaId: "transport_v1",
  },
  PACKING_MOBILE: {
    id: "PACKING_MOBILE",
    slug: "packing-mobile",
    labelFa: "بسته‌بندی سیار",
    locationPolicy: "LIVE",
    browseModes: ["map", "list"],
    defaultBrowse: "map",
    supportsBookingRequest: true,
    supportsLivePresence: true,
    pricingBases: ["PER_JOB", "PER_HOUR", "FIXED"],
    specialtySchemaId: "packing_mobile_v1",
  },
  OTHER: {
    id: "OTHER",
    slug: "other",
    labelFa: "سایر خدمات",
    locationPolicy: "STATIC",
    browseModes: ["list"],
    defaultBrowse: "list",
    supportsBookingRequest: true,
    supportsLivePresence: false,
    pricingBases: ALL_PRICING,
    specialtySchemaId: "other_v1",
  },
};

export function getServiceCategoryConfig(id: ServiceCategory): ServiceCategoryConfig {
  return SERVICE_CATEGORY_REGISTRY[id];
}

export function serviceCategoryBySlug(slug: string): ServiceCategoryConfig | undefined {
  const normalized = slug.trim().toLowerCase();
  return SERVICE_CATEGORIES.map((id) => SERVICE_CATEGORY_REGISTRY[id]).find((c) => c.slug === normalized);
}

export function assertServiceCategory(value: unknown): ServiceCategory {
  if (typeof value !== "string" || !(SERVICE_CATEGORIES as readonly string[]).includes(value)) {
    throw new Error(`Invalid service category: ${String(value)}`);
  }
  return value as ServiceCategory;
}

export function isLiveLocationPolicy(policy: ServiceLocationPolicy): boolean {
  return policy === "LIVE";
}

/**
 * All service applications require a home city + map pin so farmers can
 * see where the provider is based (LIVE presence is still optional later).
 */
export function serviceCategoriesRequireHomeCity(
  categories: readonly string[] | null | undefined,
): boolean {
  void categories;
  return true;
}

/** Exhaustiveness guard — fails compile if a category is missing from the registry. */
void (SERVICE_CATEGORIES satisfies ReadonlyArray<keyof typeof SERVICE_CATEGORY_REGISTRY>);
void (SERVICE_LOCATION_POLICIES satisfies ReadonlyArray<ServiceLocationPolicy>);
