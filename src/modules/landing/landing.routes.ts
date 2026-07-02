import { Router } from "express";

import { validate } from "@/core";

import { landingControllerInstance } from "@modules/landing/landing.controller";
import { LandingQuerySchema } from "@modules/landing/landing.dto";

const router = Router();

router.get("/", validate({ query: LandingQuerySchema }), landingControllerInstance.getHome);
router.get("/counts", landingControllerInstance.getCounts);
router.get("/banners", landingControllerInstance.getBanners);

export { router as landingRoutes };
