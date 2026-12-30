/**
 * Admin panel capabilities.
 * SUPER_ADMIN / ADMIN resolve from role; STAFF resolves from admin_staff_permissions (FK catalog).
 * Seeded slugs in admin_permissions must stay in sync with AdminPermission + ADMIN_ROUTE_PERMISSION.
 */

export const FULL_ADMIN_ROLES = ["SUPER_ADMIN", "ADMIN"] as const;

export const ADMIN_PANEL_ROLES = ["SUPER_ADMIN", "ADMIN", "STAFF"] as const;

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

export const ALL_ADMIN_PERMISSIONS: readonly AdminPermission[] = [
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

const PERMISSION_SET = new Set<string>(ALL_ADMIN_PERMISSIONS);

/** Full admin ops except user/role management — reserved for SUPER_ADMIN. */
export const ADMIN_ROLE_PERMISSIONS: readonly AdminPermission[] = ALL_ADMIN_PERMISSIONS.filter(
  (permission) => permission !== "users",
);

/** STAFF may never be granted the users module (only SUPER_ADMIN). */
export const STAFF_ASSIGNABLE_PERMISSIONS: readonly AdminPermission[] = ADMIN_ROLE_PERMISSIONS;

export const isAdminPermission = (value: string): value is AdminPermission => PERMISSION_SET.has(value);

export const isAdminPanelRole = (role?: string | null): role is AdminPanelRole =>
  Boolean(role && (ADMIN_PANEL_ROLES as readonly string[]).includes(role));

export const isFullAdminRole = (role?: string | null): boolean =>
  Boolean(role && (FULL_ADMIN_ROLES as readonly string[]).includes(role));

export const resolveAdminPermissions = (
  role?: string | null,
  grantSlugs: readonly string[] = [],
): readonly AdminPermission[] => {
  if (role === "SUPER_ADMIN") return ALL_ADMIN_PERMISSIONS;
  if (role === "ADMIN") return ADMIN_ROLE_PERMISSIONS;
  if (role === "STAFF") {
    const unique = new Set<AdminPermission>();
    for (const slug of grantSlugs) {
      if (isAdminPermission(slug) && slug !== "users") unique.add(slug);
    }
    return [...unique];
  }
  return [];
};

export const hasAdminPermission = (
  permissions: readonly string[] | undefined,
  permission: AdminPermission,
): boolean => Boolean(permissions?.includes(permission));

/** @deprecated Prefer resolveAdminPermissions + hasAdminPermission for STAFF. */
export const permissionsForRole = (role?: string | null): readonly AdminPermission[] =>
  resolveAdminPermissions(role, []);

/** @deprecated Prefer hasAdminPermission with resolved grants. */
export const roleHasPermission = (role: string | null | undefined, permission: AdminPermission): boolean =>
  resolveAdminPermissions(role, []).includes(permission);

/** API mount path (after /admin) → permission key. */
export const ADMIN_ROUTE_PERMISSION: Record<string, AdminPermission> = {
  notifications: "notifications",
  users: "users",
  "blocked-phones": "blocked-phones",
  crm: "crm",
  "user-reports": "crm",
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
