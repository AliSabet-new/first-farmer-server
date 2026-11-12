/**
 * Fine-grained admin panel capabilities.
 * SUPER_ADMIN / ADMIN get everything; scoped roles get a subset.
 */

export const FULL_ADMIN_ROLES = ["SUPER_ADMIN", "ADMIN"] as const;

export const SCOPED_ADMIN_ROLES = ["ADMIN_BLOG", "ADMIN_LISTINGS", "ADMIN_SUPPLY"] as const;

export const ADMIN_PANEL_ROLES = [...FULL_ADMIN_ROLES, ...SCOPED_ADMIN_ROLES] as const;

export type AdminPanelRole = (typeof ADMIN_PANEL_ROLES)[number];

export type AdminPermission =
  | "dashboard"
  | "notifications"
  | "users"
  | "blocked-phones"
  | "crm"
  | "classified-listings"
  | "owner-products"
  | "sms-broadcast"
  | "web-push"
  | "events"
  | "articles"
  | "categories"
  | "reports"
  | "reviews"
  | "tickets"
  | "platform-settings"
  | "billing"
  | "market-prices"
  | "videos"
  | "tags"
  | "podcast-groups"
  | "promotions"
  | "promotion-style-badges"
  | "business-applications"
  | "service-applications"
  | "businesses"
  | "service-profiles"
  | "product-supply"
  | "inputs-supply"
  | "equipment-supply"
  | "service-providers"
  | "supplier-trust-verifications"
  | "service-trust-verifications";

const ALL_PERMISSIONS: readonly AdminPermission[] = [
  "dashboard",
  "notifications",
  "users",
  "blocked-phones",
  "crm",
  "classified-listings",
  "owner-products",
  "sms-broadcast",
  "web-push",
  "events",
  "articles",
  "categories",
  "reports",
  "reviews",
  "tickets",
  "platform-settings",
  "billing",
  "market-prices",
  "videos",
  "tags",
  "podcast-groups",
  "promotions",
  "promotion-style-badges",
  "business-applications",
  "service-applications",
  "businesses",
  "service-profiles",
  "product-supply",
  "inputs-supply",
  "equipment-supply",
  "service-providers",
  "supplier-trust-verifications",
  "service-trust-verifications",
] as const;

const BLOG_PERMISSIONS: readonly AdminPermission[] = [
  "dashboard",
  "articles",
  "podcast-groups",
  "tags",
] as const;

const LISTINGS_PERMISSIONS: readonly AdminPermission[] = [
  "dashboard",
  "classified-listings",
  "owner-products",
  "promotions",
  "promotion-style-badges",
  "categories",
] as const;

const SUPPLY_PERMISSIONS: readonly AdminPermission[] = [
  "dashboard",
  "businesses",
  "business-applications",
  "product-supply",
  "inputs-supply",
  "equipment-supply",
  "supplier-trust-verifications",
  "service-profiles",
  "service-applications",
  "service-providers",
  "service-trust-verifications",
] as const;

/** Full admin ops except user/role management — reserved for SUPER_ADMIN. */
const ADMIN_PERMISSIONS: readonly AdminPermission[] = ALL_PERMISSIONS.filter(
  (permission) => permission !== "users",
);

export const ROLE_PERMISSIONS: Record<AdminPanelRole, readonly AdminPermission[]> = {
  SUPER_ADMIN: ALL_PERMISSIONS,
  ADMIN: ADMIN_PERMISSIONS,
  ADMIN_BLOG: BLOG_PERMISSIONS,
  ADMIN_LISTINGS: LISTINGS_PERMISSIONS,
  ADMIN_SUPPLY: SUPPLY_PERMISSIONS,
};

export const isAdminPanelRole = (role?: string | null): role is AdminPanelRole =>
  Boolean(role && (ADMIN_PANEL_ROLES as readonly string[]).includes(role));

export const isFullAdminRole = (role?: string | null): boolean =>
  Boolean(role && (FULL_ADMIN_ROLES as readonly string[]).includes(role));

export const permissionsForRole = (role?: string | null): readonly AdminPermission[] => {
  if (!isAdminPanelRole(role)) return [];
  return ROLE_PERMISSIONS[role];
};

export const roleHasPermission = (role: string | null | undefined, permission: AdminPermission): boolean =>
  permissionsForRole(role).includes(permission);

/** API mount path (after /admin) → permission key. */
export const ADMIN_ROUTE_PERMISSION: Record<string, AdminPermission> = {
  notifications: "notifications",
  users: "users",
  "blocked-phones": "blocked-phones",
  crm: "crm",
  "classified-listings": "classified-listings",
  "owner-products": "owner-products",
  "sms-broadcast": "sms-broadcast",
  "web-push": "web-push",
  events: "events",
  articles: "articles",
  categories: "categories",
  reports: "reports",
  reviews: "reviews",
  tickets: "tickets",
  "platform-settings": "platform-settings",
  billing: "billing",
  "market-prices": "market-prices",
  videos: "videos",
  tags: "tags",
  "podcast-groups": "podcast-groups",
  promotions: "promotions",
  "promotion-style-badges": "promotion-style-badges",
  "business-applications": "business-applications",
  "service-applications": "service-applications",
  businesses: "businesses",
  "service-profiles": "service-profiles",
  "product-supply": "product-supply",
  "inputs-supply": "inputs-supply",
  "equipment-supply": "equipment-supply",
  "service-providers": "service-providers",
  "supplier-trust-verifications": "supplier-trust-verifications",
  "service-trust-verifications": "service-trust-verifications",
};
