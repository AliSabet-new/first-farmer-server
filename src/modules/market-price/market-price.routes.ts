import { Router } from "express";

import { validate } from "@/core";

import { marketPriceControllerInstance } from "@modules/market-price/market-price.controller";
import {
  MarketPriceHubIdParamSchema,
  MarketPriceHubItemsQuerySchema,
  MarketPriceLandingQuerySchema,
} from "@modules/market-price/market-price.dto";

const router = Router();

router.get("/hubs", marketPriceControllerInstance.listHubs);
router.get(
  "/hubs/:hubId/items",
  validate({ params: MarketPriceHubIdParamSchema, query: MarketPriceHubItemsQuerySchema }),
  marketPriceControllerInstance.listHubItems,
);
router.get("/landing", validate({ query: MarketPriceLandingQuerySchema }), marketPriceControllerInstance.listLanding);

export { router as marketPriceRoutes };
