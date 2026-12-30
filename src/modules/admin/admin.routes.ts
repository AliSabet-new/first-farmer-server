import { Router } from "express";

import { ErrorDefinitions } from "@/common";
import { AppError, authMiddlewareInstance, catchAsync } from "@/core";

import {
  ADMIN_PANEL_ROLES,
  ADMIN_ROUTE_PERMISSION,
  hasAdminPermission,
  resolveAdminPermissions,
  type AdminPermission,
} from "@modules/admin/admin-permissions";
import { adminStaffPermissionRoutes, adminStaffPermissionService } from "@modules/admin/staff-permissions";
import { adminNotificationRoutes } from "@modules/admin/notifications";
import { adminUserRoutes } from "@modules/admin/users";
import { adminBlockedPhoneRoutes } from "@modules/admin/blocked-phones/admin-blocked-phone.routes";
import { adminClassifiedListingRoutes } from "@modules/admin/classified-listings/admin-classified-listing.routes";
import { adminCategoryExportRoutes } from "@modules/admin/category-export/category-export.routes";
import { adminOwnerProductRoutes } from "@modules/admin/owner-products/admin-owner-product.routes";
import { adminSmsBroadcastRoutes } from "@modules/admin/sms-broadcast/admin-sms-broadcast.routes";
import { adminWebPushRoutes } from "@modules/admin/web-push/admin-web-push.routes";
import { adminEventRoutes } from "@modules/admin/events/admin-event.routes";
import { adminArticleRoutes } from "@modules/admin/articles/admin-article.routes";
import { adminCategoryRoutes } from "@modules/admin/categories/admin-category.routes";
import { adminReportRoutes } from "@modules/admin/reports/admin-report.routes";
import { adminTicketRoutes } from "@modules/admin/tickets/admin-ticket.routes";
import { adminPlatformSettingsRoutes } from "@modules/admin/platform-settings";
import { adminBillingRoutes } from "@modules/admin/billing/admin-billing.routes";
import { adminMarketPriceRoutes } from "@modules/admin/market-prices";
import { adminVideoRoutes } from "@modules/admin/videos/admin-video.routes";
import { adminTagRoutes } from "@modules/admin/tags/admin-tag.routes";
import { adminPodcastGroupRoutes } from "@modules/admin/podcast-groups/admin-podcast-group.routes";
import { adminReviewRoutes } from "@modules/admin/reviews";
import { adminListingPromotionRoutes } from "@modules/admin/listing-promotions/admin-listing-promotion.routes";
import { adminPromotionStyleBadgeRoutes } from "@modules/admin/promotion-style-badges/admin-promotion-style-badge.routes";
import { adminBusinessApplicationRoutes, adminBusinessRoutes } from "@modules/admin/business-applications/admin-business-application.routes";
import { adminProductSupplyRoutes } from "@modules/product-supply/product-supply.routes";
import { adminInputsSupplyRoutes } from "@modules/inputs-supply/inputs-supply.routes";
import { adminEquipmentSupplyRoutes } from "@modules/equipment-supply/equipment-supply.routes";
import { adminSupplierTrustRoutes } from "@modules/admin/supplier-trust";
import { adminServiceTrustRoutes } from "@modules/admin/service-trust";
import { adminServiceProfileRoutes } from "@modules/admin/service-profiles/admin-service-profile.routes";
import { adminCrmRoutes } from "@modules/admin/crm";
import { adminUserReportRoutes } from "@modules/admin/user-reports";
import { adminServiceRoutes, adminServiceApplicationRoutes } from "@modules/service-providers";

const router = Router();

const attachAdminPermissions = catchAsync(async (req, _res, next) => {
  if (!req.userId || !req.role) {
    return next(new AppError(...ErrorDefinitions.Auth.Unauthorized));
  }

  if (req.role === "SUPER_ADMIN" || req.role === "ADMIN") {
    req.adminPermissions = [...resolveAdminPermissions(req.role, [])];
    return next();
  }

  if (req.role === "STAFF") {
    const slugs = await adminStaffPermissionService.listGrantSlugsForUser(req.userId);
    req.adminPermissions = [...resolveAdminPermissions("STAFF", slugs)];
    return next();
  }

  req.adminPermissions = [];
  next();
});

const requirePermission = (permission: AdminPermission) =>
  catchAsync(async (req, _res, next) => {
    if (!hasAdminPermission(req.adminPermissions, permission)) {
      return next(new AppError(...ErrorDefinitions.Auth.Forbidden));
    }
    next();
  });

const mount = (path: keyof typeof ADMIN_ROUTE_PERMISSION, routes: Router) => {
  const permission = ADMIN_ROUTE_PERMISSION[path];
  router.use(`/${path}`, requirePermission(permission), routes);
};

router.use(
  authMiddlewareInstance.authenticate,
  authMiddlewareInstance.authorization([...ADMIN_PANEL_ROLES]),
  attachAdminPermissions,
);

router.use("/category-exports", adminCategoryExportRoutes);

router.use("/permission-catalog", adminStaffPermissionRoutes);

mount("notifications", adminNotificationRoutes);
mount("users", adminUserRoutes);
mount("blocked-phones", adminBlockedPhoneRoutes);
mount("crm", adminCrmRoutes);
mount("user-reports", adminUserReportRoutes);
mount("classified-listings", adminClassifiedListingRoutes);
mount("owner-products", adminOwnerProductRoutes);
mount("sms-broadcast", adminSmsBroadcastRoutes);
mount("web-push", adminWebPushRoutes);
mount("events", adminEventRoutes);
mount("articles", adminArticleRoutes);
mount("categories", adminCategoryRoutes);
mount("reports", adminReportRoutes);
mount("reviews", adminReviewRoutes);
mount("tickets", adminTicketRoutes);
mount("platform-settings", adminPlatformSettingsRoutes);
mount("billing", adminBillingRoutes);
mount("market-prices", adminMarketPriceRoutes);
mount("videos", adminVideoRoutes);
mount("tags", adminTagRoutes);
mount("podcast-groups", adminPodcastGroupRoutes);
mount("promotions", adminListingPromotionRoutes);
mount("promotion-style-badges", adminPromotionStyleBadgeRoutes);
mount("business-applications", adminBusinessApplicationRoutes);
mount("service-applications", adminServiceApplicationRoutes);
mount("businesses", adminBusinessRoutes);
mount("service-profiles", adminServiceProfileRoutes);
mount("product-supply", adminProductSupplyRoutes);
mount("inputs-supply", adminInputsSupplyRoutes);
mount("equipment-supply", adminEquipmentSupplyRoutes);
mount("service-providers", adminServiceRoutes);
mount("supplier-trust-verifications", adminSupplierTrustRoutes);
mount("service-trust-verifications", adminServiceTrustRoutes);

export { router as adminRoutes };
