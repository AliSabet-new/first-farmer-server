// 3rd-party lib
import { Router } from "express";

import { smsServiceInstance } from "@/modules/sms/sms.listener";

import { authRoutes } from "@modules/auth";
import { userRoutes } from "@modules/user";
import { healthRoutes } from "@/modules/health/health.route";
import { notificationRoutes } from "@modules/notification";
import { adminRoutes } from "@modules/admin/admin.routes";
import { locationRoutes } from "@modules/location";
import { categoryRoutes } from "@modules/category";
import { classifiedListingRoutes } from "@modules/classified-listing";
import { ownerProductRoutes } from "@modules/owner-product";
import { productAnalyticsRoutes } from "@modules/product-analytics";
import { eventRoutes } from "@modules/event";
import { articleRoutes } from "@modules/article";
import { blogRoutes } from "@modules/blog";
import { reportRoutes } from "@modules/report";
import { savedItemRoutes } from "@modules/saved-item";
import { ticketRoutes } from "@modules/ticket";
import { platformSettingsRoutes } from "@modules/platform-settings";
import { conversationRoutes } from "@modules/conversation";
import { followRoutes } from "@modules/follow";
import { businessFollowRoutes } from "@modules/business-follow";
import { landingRoutes } from "@modules/landing";
import { searchRoutes } from "@modules/search";
import { landingControllerInstance } from "@modules/landing/landing.controller";
import { marketPriceRoutes } from "@modules/market-price";
import { listingPromotionRoutes } from "@modules/listing-promotion";
import { promotionStyleBadgeRoutes } from "@modules/promotion-style-badge";
import { walletRoutes } from "@modules/wallet";
import { paymentRoutes } from "@modules/payment";
import { videoRoutes } from "@modules/video";
import { tagRoutes } from "@modules/tag";
import { supplierApplicationRoutes } from "@modules/supplier-application";
import { businessRoutes } from "@modules/business";
import { catalogProductRoutes } from "@modules/catalog-product";
import { productOfferRoutes } from "@modules/product-offer";
import { marketplaceRoutes } from "@modules/marketplace";
import { supplierProductRoutes } from "@modules/supplier-product";
import { equipmentRoutes } from "@modules/equipment";

const rootRouter = Router();

// --- Register Listeners ------------------------------------------------------
smsServiceInstance.registerListeners();

// ─── Infrastructure ──────────────────────────────────────────────────────────
rootRouter.use("/health", healthRoutes);

// ─── Auth ────────────────────────────────────────────────────────────────────
rootRouter.use("/auth", authRoutes);

// ─── Users (profile) ─────────────────────────────────────────────────────────
rootRouter.use("/users", userRoutes);

// ─── Notifications ───────────────────────────────────────────────────────────
rootRouter.use("/notifications", notificationRoutes);

// ─── Locations (provinces / cities) ──────────────────────────────────────────
rootRouter.use("/locations", locationRoutes);

// ─── Categories (by domain: CLASSIFIED, OWNER_PRODUCT, EVENT) ─────────────────
rootRouter.use("/categories", categoryRoutes);

// ─── Classified ads & owner products (legacy: advertisements / properties) ───
rootRouter.use("/classified-listings", classifiedListingRoutes);
rootRouter.use("/owner-products", ownerProductRoutes);
rootRouter.use("/analytics", productAnalyticsRoutes);

// ─── Listing promotions (upgrade, discount, quick sale, special sale) ────────
rootRouter.use("/listing-promotions", listingPromotionRoutes);
rootRouter.use("/promotion-style-badges", promotionStyleBadgeRoutes);

// ─── Wallet (balance, top-up, transaction history) ───────────────────────────
rootRouter.use("/wallet", walletRoutes);
rootRouter.use("/payments", paymentRoutes);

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
rootRouter.use("/business-follows", businessFollowRoutes);
rootRouter.use("/tickets", ticketRoutes);

// ─── Platform settings (public config: expiry, fees, landing banners) ────────
rootRouter.use("/platform-settings", platformSettingsRoutes);

// ─── Landing home feed (banners, counts, recent listings, prices, news, events) ─
rootRouter.use("/landing", landingRoutes);
rootRouter.use("/search", searchRoutes);
rootRouter.get("/stats/approved-counts", landingControllerInstance.getCounts);

// ─── Official market prices ───────────────────────────────────────────────────
rootRouter.use("/market-prices", marketPriceRoutes);

// ─── Supplier / business marketplace ─────────────────────────────────────────
rootRouter.use("/supplier-applications", supplierApplicationRoutes);
rootRouter.use("/businesses", businessRoutes);
rootRouter.use("/catalog/products", catalogProductRoutes);
rootRouter.use("/supplier-products", supplierProductRoutes);
/** @deprecated Prefer /supplier-products — legacy priced offers. */
rootRouter.use("/product-offers", productOfferRoutes);
rootRouter.use("/marketplace", marketplaceRoutes);
rootRouter.use("/equipment", equipmentRoutes);

// ─── Conversations (DM + listing chats) ──────────────────────────────────────
rootRouter.use("/conversations", conversationRoutes);

// ─── Admin ───────────────────────────────────────────────────────────────────
rootRouter.use("/admin", adminRoutes);

export default rootRouter;
