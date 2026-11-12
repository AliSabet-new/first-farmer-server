import { Router } from "express";

import { validate } from "@/core";

import { landingControllerInstance } from "@modules/landing/landing.controller";
import { LandingMapMarkersQuerySchema, LandingQuerySchema } from "@modules/landing/landing.dto";

const router = Router();

router.use((_req, res, next) => {
  res.setHeader(
    "Cache-Control",
    "public, max-age=60, stale-while-revalidate=300",
  );
  next();
});

router.get("/", validate({ query: LandingQuerySchema }), landingControllerInstance.getHome);
router.get("/bootstrap", landingControllerInstance.getBootstrap);
router.get(
  "/below-fold",
  validate({
    query: LandingQuerySchema.pick({
      classifiedLimit: true,
      ownerProductLimit: true,
      articleLimit: true,
      eventLimit: true,
      hotSearchLimit: true,
    }),
  }),
  landingControllerInstance.getBelowFold,
);
router.get("/counts", landingControllerInstance.getCounts);
router.get("/banners", landingControllerInstance.getBanners);
router.get("/popups", landingControllerInstance.getPopups);
router.get("/promo-banners", landingControllerInstance.getPromoBanners);
router.get("/about", landingControllerInstance.getAbout);
router.get("/market-prices", landingControllerInstance.getMarketPrices);
router.get(
  "/owner-products",
  validate({ query: LandingQuerySchema.pick({ ownerProductLimit: true }) }),
  landingControllerInstance.getOwnerProducts,
);
router.get("/ads", validate({ query: LandingQuerySchema.pick({ classifiedLimit: true }) }), landingControllerInstance.getAds);
router.get("/map-promo", landingControllerInstance.getMapPromo);
router.get(
  "/map-markers",
  validate({ query: LandingMapMarkersQuerySchema }),
  landingControllerInstance.getMapMarkers,
);
router.get("/services", landingControllerInstance.getServices);
router.get("/newest-suppliers", landingControllerInstance.getNewestSuppliers);
router.get("/stories", landingControllerInstance.getStories);
router.get("/media", landingControllerInstance.getMedia);
router.get("/news", validate({ query: LandingQuerySchema.pick({ articleLimit: true }) }), landingControllerInstance.getNews);
router.get("/events", validate({ query: LandingQuerySchema.pick({ eventLimit: true }) }), landingControllerInstance.getEvents);
router.get(
  "/hot-searches",
  validate({ query: LandingQuerySchema.pick({ hotSearchLimit: true }) }),
  landingControllerInstance.getHotSearches,
);
router.get(
  "/special-sales",
  validate({ query: LandingQuerySchema.pick({ specialSaleLimit: true }) }),
  landingControllerInstance.getSpecialSales,
);

export { router as landingRoutes };
