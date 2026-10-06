import { Router } from "express";

import { authMiddlewareInstance } from "@/core";

import { adminNotificationRoutes } from "@modules/admin/notifications";
import { adminUserRoutes } from "@modules/admin/users";
import { adminBlockedPhoneRoutes } from "@modules/admin/blocked-phones/admin-blocked-phone.routes";
import { adminClassifiedListingRoutes } from "@modules/admin/classified-listings/admin-classified-listing.routes";
import { adminOwnerProductRoutes } from "@modules/admin/owner-products/admin-owner-product.routes";
import { adminSmsBroadcastRoutes } from "@modules/admin/sms-broadcast/admin-sms-broadcast.routes";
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
import { adminServiceRoutes, adminServiceApplicationRoutes } from "@modules/service-providers";

const router = Router();

router.use(authMiddlewareInstance.authenticate, authMiddlewareInstance.authorization(["ADMIN", "SUPER_ADMIN"]));

router.use("/notifications", adminNotificationRoutes);
router.use("/users", adminUserRoutes);
router.use("/blocked-phones", adminBlockedPhoneRoutes);
router.use("/crm", adminCrmRoutes);
router.use("/classified-listings", adminClassifiedListingRoutes);
router.use("/owner-products", adminOwnerProductRoutes);
router.use("/sms-broadcast", adminSmsBroadcastRoutes);
router.use("/events", adminEventRoutes);
router.use("/articles", adminArticleRoutes);
router.use("/categories", adminCategoryRoutes);
router.use("/reports", adminReportRoutes);
router.use("/reviews", adminReviewRoutes);
router.use("/tickets", adminTicketRoutes);
router.use("/platform-settings", adminPlatformSettingsRoutes);
router.use("/billing", adminBillingRoutes);
router.use("/market-prices", adminMarketPriceRoutes);
router.use("/videos", adminVideoRoutes);
router.use("/tags", adminTagRoutes);
router.use("/promotions", adminListingPromotionRoutes);
router.use("/promotion-style-badges", adminPromotionStyleBadgeRoutes);
router.use("/business-applications", adminBusinessApplicationRoutes);
router.use("/service-applications", adminServiceApplicationRoutes);
router.use("/businesses", adminBusinessRoutes);
router.use("/service-profiles", adminServiceProfileRoutes);
router.use("/product-supply", adminProductSupplyRoutes);
router.use("/inputs-supply", adminInputsSupplyRoutes);
router.use("/equipment-supply", adminEquipmentSupplyRoutes);
router.use("/service-providers", adminServiceRoutes);
router.use("/supplier-trust-verifications", adminSupplierTrustRoutes);
router.use("/service-trust-verifications", adminServiceTrustRoutes);

export { router as adminRoutes };
