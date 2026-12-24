// 3rd-party lib
import { Router } from "express";

import { smsServiceInstance } from "@/modules/sms/sms.listener";
import { requestAlertSmsRoutes } from "@modules/request-alert-sms/request-alert-sms.routes";

import { authRoutes } from "@modules/auth";
import { identityRoutes } from "@modules/identity";
import { userRoutes } from "@modules/user";
import { healthRoutes } from "@/modules/health/health.route";
import { notificationRoutes } from "@modules/notification";
import { webPushRoutes } from "@/modules/web-push/web-push.routes";
import { adminRoutes } from "@modules/admin/admin.routes";
import { locationRoutes } from "@modules/location";
import { categoryRoutes } from "@modules/category";
import { classifiedListingRoutes } from "@modules/classified-listing";
import { ownerProductRoutes } from "@modules/owner-product";
import { productAnalyticsRoutes } from "@modules/product-analytics";
import { entryChannelRoutes } from "@modules/entry-channel";
import { eventRoutes } from "@modules/event";
import { articleRoutes } from "@modules/article";
import { blogRoutes } from "@modules/blog";
import { reportRoutes } from "@modules/report";
import { savedItemRoutes } from "@modules/saved-item";
import { ticketRoutes } from "@modules/ticket";
import { platformSettingsRoutes } from "@modules/platform-settings";
import { conversationRoutes } from "@modules/conversation";
import { followRoutes } from "@modules/follow";
import { landingRoutes } from "@modules/landing";
import { searchRoutes } from "@modules/search";
import { landingControllerInstance } from "@modules/landing/landing.controller";
import { marketPriceRoutes } from "@modules/market-price";
import { listingPromotionRoutes } from "@modules/listing-promotion";
import { promotionStyleBadgeRoutes } from "@modules/promotion-style-badge";
import { walletRoutes } from "@modules/wallet";
import { paymentRoutes } from "@modules/payment";
import { referralRoutes } from "@modules/referral";
import { videoRoutes } from "@modules/video";
import { tagRoutes } from "@modules/tag";
import {
  businessApplicationRoutes,
  businessCoworkerRoutes,
  equipmentPublicRoutes,
  inputsPublicRoutes,
  myBusinessRoutes,
  supplierRoutes,
} from "@modules/business";
import { businessReviewRoutes } from "@modules/business/business-review.routes";
import { productSupplyRoutes } from "@modules/product-supply/product-supply.routes";
import { inputsSupplyRoutes } from "@modules/inputs-supply/inputs-supply.routes";
import { equipmentSupplyRoutes } from "@modules/equipment-supply/equipment-supply.routes";
import {
  serviceProvidersPublicRoutes,
  serviceCategoryRoutes,
  serviceOfferingsPublicRoutes,
  serviceJobsRoutes,
  serviceApplicationRoutes,
  meServiceRoutes,
} from "@modules/service-providers";

const rootRouter = Router();

// --- Register Listeners ------------------------------------------------------
smsServiceInstance.registerListeners();

// ─── Infrastructure ──────────────────────────────────────────────────────────
rootRouter.use("/health", healthRoutes);

// ─── Auth ────────────────────────────────────────────────────────────────────
rootRouter.use("/auth", authRoutes);
rootRouter.use("/identity", identityRoutes);

// ─── Users (profile) ─────────────────────────────────────────────────────────
rootRouter.use("/users", userRoutes);

// ─── Notifications ───────────────────────────────────────────────────────────
rootRouter.use("/notifications", notificationRoutes);
rootRouter.use("/push", webPushRoutes);

// ─── Locations (provinces / cities) ──────────────────────────────────────────
rootRouter.use("/locations", locationRoutes);

// ─── Categories (by domain: CLASSIFIED, OWNER_PRODUCT, EVENT) ─────────────────
rootRouter.use("/categories", categoryRoutes);

// ─── Classified ads & owner products (legacy: advertisements / properties) ───
rootRouter.use("/classified-listings", classifiedListingRoutes);
rootRouter.use("/owner-products", ownerProductRoutes);
rootRouter.use("/analytics", productAnalyticsRoutes);
rootRouter.use("/analytics", entryChannelRoutes);

// ─── Listing promotions (upgrade, discount, quick sale, special sale) ────────
rootRouter.use("/listing-promotions", listingPromotionRoutes);
rootRouter.use("/promotion-style-badges", promotionStyleBadgeRoutes);

// ─── Wallet (balance, top-up, transaction history) ───────────────────────────
rootRouter.use("/wallet", walletRoutes);
rootRouter.use("/payments", paymentRoutes);
rootRouter.use("/referral", referralRoutes);

// ─── Content tags ─────────────────────────────────────────────────────────────
rootRouter.use("/tags", tagRoutes);

// ─── Videos (Arvan Cloud VOD: upload, transcode status, management) ───────────
rootRouter.use("/videos", videoRoutes);

// ─── Events (legacy: agricultural calendar) ──────────────────────────────────
rootRouter.use("/events", eventRoutes);

// ─── Articles (news) ─────────────────────────────────────────────────────────
rootRouter.use("/articles", articleRoutes);

// ─── Blog (magazine) ─────────────────────────────────────────────────────────
rootRouter.use("/blog", blogRoutes);

// ─── Reports & support tickets ───────────────────────────────────────────────
rootRouter.use("/reports", reportRoutes);
rootRouter.use("/saves", savedItemRoutes);
rootRouter.use("/follows", followRoutes);
rootRouter.use("/tickets", ticketRoutes);

// ─── Platform settings (public config: expiry, fees, landing banners) ────────
rootRouter.use("/platform-settings", platformSettingsRoutes);

// ─── Landing home feed (banners, counts, recent listings, prices, news, events) ─
rootRouter.use("/landing", landingRoutes);
rootRouter.use("/search", searchRoutes);
rootRouter.get("/stats/approved-counts", landingControllerInstance.getCounts);

// ─── Official market prices ───────────────────────────────────────────────────
rootRouter.use("/market-prices", marketPriceRoutes);

// ─── Conversations (DM + listing chats) ──────────────────────────────────────
rootRouter.use("/conversations", conversationRoutes);

// ─── Business platform (parent + PRODUCT / INPUTS / EQUIPMENT goods suppliers) ─
rootRouter.use("/business-applications", businessApplicationRoutes);
rootRouter.use("/businesses", businessCoworkerRoutes);
rootRouter.use("/businesses", businessReviewRoutes);
rootRouter.use("/me/business", myBusinessRoutes);
rootRouter.use("/product-suppliers", supplierRoutes);
rootRouter.use("/inputs-suppliers", inputsPublicRoutes);
rootRouter.use("/equipment-suppliers", equipmentPublicRoutes);
// Legacy aliases — prefer *-suppliers paths
rootRouter.use("/suppliers", supplierRoutes);
rootRouter.use("/inputs", inputsPublicRoutes);
rootRouter.use("/tajhizat", equipmentPublicRoutes);
rootRouter.use("/product-supply", productSupplyRoutes);
rootRouter.use("/inputs-supply", inputsSupplyRoutes);
rootRouter.use("/equipment-supply", equipmentSupplyRoutes);

// ─── Service PROVIDERS (farm work — NOT goods suppliers; no listings/inquiries) ─
rootRouter.use("/service-applications", serviceApplicationRoutes);
rootRouter.use("/service-providers", serviceProvidersPublicRoutes);
rootRouter.use("/services/:category", serviceCategoryRoutes);
rootRouter.use("/service-offerings", serviceOfferingsPublicRoutes);
rootRouter.use("/service-jobs", serviceJobsRoutes);
rootRouter.use("/me/service", meServiceRoutes);
rootRouter.use("/me/request-alert-sms", requestAlertSmsRoutes);

// ─── Admin ───────────────────────────────────────────────────────────────────
rootRouter.use("/admin", adminRoutes);

export default rootRouter;
