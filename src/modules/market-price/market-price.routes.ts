import { Router } from "express";

import { validate } from "@/core";

import { marketPriceControllerInstance } from "@modules/market-price/market-price.controller";
import { MarketPriceLandingQuerySchema } from "@modules/market-price/market-price.dto";

const router = Router();

router.get("/hubs", marketPriceControllerInstance.listHubs);
router.get("/landing", validate({ query: MarketPriceLandingQuerySchema }), marketPriceControllerInstance.listLanding);

export { router as marketPriceRoutes };
