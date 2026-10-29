import { Router } from "express";

import { authMiddlewareInstance, validate } from "@/core";

import { compareControllerInstance } from "@modules/compare/compare.controller";
import {
  CompareHandoffInsightsQuerySchema,
  CompareHomeQuerySchema,
  CompareMarketplaceQuerySchema,
  CompareOverviewQuerySchema,
  CompareResolveQuerySchema,
  CompareSearchQuerySchema,
} from "@modules/compare/compare.dto";
import { compareWatchlistControllerInstance } from "@modules/compare/compare-watchlist.controller";
import {
  CompareWatchlistAddSchema,
  CompareWatchlistPatchSchema,
  CompareWatchlistTrackedItemParamSchema,
} from "@modules/compare/compare-watchlist.dto";
import { compareQueryWatchlistControllerInstance } from "@modules/compare/compare-query-watchlist.controller";
import {
  CompareQueryWatchlistAddSchema,
  CompareQueryWatchlistIdParamSchema,
  CompareQueryWatchlistPatchSchema,
} from "@modules/compare/compare-query-watchlist.dto";

const router = Router();

router.get("/home", validate({ query: CompareHomeQuerySchema }), compareControllerInstance.home);
router.get(
  "/overview",
  validate({ query: CompareOverviewQuerySchema }),
  compareControllerInstance.overview,
);
router.get(
  "/resolve",
  validate({ query: CompareResolveQuerySchema }),
  compareControllerInstance.resolve,
);
router.get(
  "/marketplace",
  validate({ query: CompareMarketplaceQuerySchema }),
  compareControllerInstance.marketplace,
);
router.get(
  "/handoff-insights",
  validate({ query: CompareHandoffInsightsQuerySchema }),
  compareControllerInstance.handoffInsights,
);
router.get(
  "/search",
  validate({ query: CompareSearchQuerySchema }),
  compareControllerInstance.search,
);

router.get(
  "/watchlist",
  authMiddlewareInstance.authenticate,
  compareWatchlistControllerInstance.list,
);
router.post(
  "/watchlist",
  authMiddlewareInstance.authenticate,
  validate({ body: CompareWatchlistAddSchema }),
  compareWatchlistControllerInstance.add,
);
router.patch(
  "/watchlist/:trackedItemId",
  authMiddlewareInstance.authenticate,
  validate({
    params: CompareWatchlistTrackedItemParamSchema,
    body: CompareWatchlistPatchSchema,
  }),
  compareWatchlistControllerInstance.patchNotify,
);
router.delete(
  "/watchlist/:trackedItemId",
  authMiddlewareInstance.authenticate,
  validate({ params: CompareWatchlistTrackedItemParamSchema }),
  compareWatchlistControllerInstance.remove,
);

router.get(
  "/query-watchlist",
  authMiddlewareInstance.authenticate,
  compareQueryWatchlistControllerInstance.list,
);
router.post(
  "/query-watchlist",
  authMiddlewareInstance.authenticate,
  validate({ body: CompareQueryWatchlistAddSchema }),
  compareQueryWatchlistControllerInstance.add,
);
router.patch(
  "/query-watchlist/:id",
  authMiddlewareInstance.authenticate,
  validate({
    params: CompareQueryWatchlistIdParamSchema,
    body: CompareQueryWatchlistPatchSchema,
  }),
  compareQueryWatchlistControllerInstance.patchNotify,
);
router.delete(
  "/query-watchlist/:id",
  authMiddlewareInstance.authenticate,
  validate({ params: CompareQueryWatchlistIdParamSchema }),
  compareQueryWatchlistControllerInstance.remove,
);

export { router as compareRoutes };
