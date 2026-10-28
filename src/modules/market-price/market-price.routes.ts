import { Router } from "express";
import { z } from "zod";

import { validate } from "@/core";

import { marketPriceControllerInstance } from "@modules/market-price/market-price.controller";
import {
  MarketPriceHubIdParamSchema,
  MarketPriceHubItemsQuerySchema,
  MarketPriceLandingQuerySchema,
  MarketPriceTrackedItemHistoryQuerySchema,
  MarketPriceTrackedItemIdParamSchema,
} from "@modules/market-price/market-price.dto";

const router = Router();

router.get("/hubs", marketPriceControllerInstance.listHubs);
router.get(
  "/hubs/:hubId/items",
  validate({ params: MarketPriceHubIdParamSchema, query: MarketPriceHubItemsQuerySchema }),
  marketPriceControllerInstance.listHubItems,
);
router.get("/landing", validate({ query: MarketPriceLandingQuerySchema }), marketPriceControllerInstance.listLanding);
router.get(
  "/commodities/search",
  validate({ query: z.object({ q: z.string().trim().min(1).max(100) }) }),
  marketPriceControllerInstance.searchCommodities,
);
router.get(
  "/tracked-items/:id/history",
  validate({
    params: MarketPriceTrackedItemIdParamSchema,
    query: MarketPriceTrackedItemHistoryQuerySchema,
  }),
  marketPriceControllerInstance.getTrackedItemHistory,
);

export { router as marketPriceRoutes };
