import { Router } from "express";

import { validate } from "@/core";

import { AdminIntIdParamSchema } from "@modules/admin/shared.dto";
import {
  adminMarketPriceCommodityIconUpload,
  adminMarketPriceController,
  adminMarketPriceImportUpload,
} from "@modules/admin/market-prices/admin-market-price.controller";
import {
  AdminLandingMarketPricesConfigSchema,
  AdminMarketPriceLandingOrderSchema,
  AdminMarketPriceCommodityBodySchema,
  AdminMarketPriceCommodityListQuerySchema,
  AdminMarketPriceCommodityUpdateSchema,
  AdminMarketPriceHubBodySchema,
  AdminMarketPriceHubIdParamSchema,
  AdminMarketPriceHubUpdateSchema,
  AdminMarketPriceImportQuerySchema,
  AdminMarketPriceImportTemplateQuerySchema,
  AdminMarketPriceSnapshotBodySchema,
  AdminMarketPriceSnapshotListQuerySchema,
  AdminMarketPriceSnapshotUpdateSchema,
  AdminMarketPriceTrackedItemBodySchema,
  AdminMarketPriceTrackedItemOrderSchema,
  AdminMarketPriceTrackedItemUpdateSchema,
  AdminMarketPriceVariantBodySchema,
  AdminMarketPriceVariantUpdateSchema,
} from "@modules/admin/market-prices/admin-market-price.dto";

const router = Router();

router.get("/landing-config", adminMarketPriceController.getLandingConfig);
router.patch(
  "/landing-config",
  validate({ body: AdminLandingMarketPricesConfigSchema }),
  adminMarketPriceController.updateLandingConfig,
);
router.get("/landing-items", adminMarketPriceController.listLandingItems);
router.post(
  "/landing-items/order",
  validate({ body: AdminMarketPriceLandingOrderSchema }),
  adminMarketPriceController.reorderLandingItems,
);

router.get(
  "/import/template",
  validate({ query: AdminMarketPriceImportTemplateQuerySchema }),
  adminMarketPriceController.downloadImportTemplate,
);
router.post(
  "/import",
  adminMarketPriceImportUpload,
  validate({ query: AdminMarketPriceImportQuerySchema }),
  adminMarketPriceController.importFromSpreadsheet,
);

router.get("/hubs", adminMarketPriceController.listHubs);
router.get("/hubs/:id", validate({ params: AdminIntIdParamSchema }), adminMarketPriceController.getHub);
router.post("/hubs", validate({ body: AdminMarketPriceHubBodySchema }), adminMarketPriceController.createHub);
router.patch(
  "/hubs/:id",
  validate({ params: AdminIntIdParamSchema, body: AdminMarketPriceHubUpdateSchema }),
  adminMarketPriceController.updateHub,
);
router.delete("/hubs/:id", validate({ params: AdminIntIdParamSchema }), adminMarketPriceController.deleteHub);

router.get(
  "/commodities",
  validate({ query: AdminMarketPriceCommodityListQuerySchema }),
  adminMarketPriceController.listCommodities,
);
router.get(
  "/commodities/:id",
  validate({ params: AdminIntIdParamSchema }),
  adminMarketPriceController.getCommodity,
);
router.post(
  "/commodities",
  adminMarketPriceCommodityIconUpload,
  validate({ body: AdminMarketPriceCommodityBodySchema }),
  adminMarketPriceController.createCommodity,
);
router.patch(
  "/commodities/:id",
  adminMarketPriceCommodityIconUpload,
  validate({ params: AdminIntIdParamSchema, body: AdminMarketPriceCommodityUpdateSchema }),
  adminMarketPriceController.updateCommodity,
);
router.delete(
  "/commodities/:id",
  validate({ params: AdminIntIdParamSchema }),
  adminMarketPriceController.deleteCommodity,
);

router.post(
  "/variants",
  validate({ body: AdminMarketPriceVariantBodySchema }),
  adminMarketPriceController.createVariant,
);
router.patch(
  "/variants/:id",
  validate({ params: AdminIntIdParamSchema, body: AdminMarketPriceVariantUpdateSchema }),
  adminMarketPriceController.updateVariant,
);
router.delete(
  "/variants/:id",
  validate({ params: AdminIntIdParamSchema }),
  adminMarketPriceController.deleteVariant,
);

router.get(
  "/hubs/:hubId/tracked-items",
  validate({ params: AdminMarketPriceHubIdParamSchema }),
  adminMarketPriceController.listTrackedItems,
);
router.post(
  "/hubs/:hubId/tracked-items",
  validate({ params: AdminMarketPriceHubIdParamSchema, body: AdminMarketPriceTrackedItemBodySchema }),
  adminMarketPriceController.createTrackedItem,
);
router.post(
  "/hubs/:hubId/tracked-items/order",
  validate({ params: AdminMarketPriceHubIdParamSchema, body: AdminMarketPriceTrackedItemOrderSchema }),
  adminMarketPriceController.reorderTrackedItems,
);
router.patch(
  "/tracked-items/:id",
  validate({ params: AdminIntIdParamSchema, body: AdminMarketPriceTrackedItemUpdateSchema }),
  adminMarketPriceController.updateTrackedItem,
);
router.delete(
  "/tracked-items/:id",
  validate({ params: AdminIntIdParamSchema }),
  adminMarketPriceController.deleteTrackedItem,
);
router.get(
  "/tracked-items/:id/history",
  validate({ params: AdminIntIdParamSchema }),
  adminMarketPriceController.getTrackedItemHistory,
);

router.get(
  "/snapshots",
  validate({ query: AdminMarketPriceSnapshotListQuerySchema }),
  adminMarketPriceController.listSnapshots,
);
router.post(
  "/snapshots",
  validate({ body: AdminMarketPriceSnapshotBodySchema }),
  adminMarketPriceController.upsertSnapshot,
);
router.patch(
  "/snapshots/:id",
  validate({ params: AdminIntIdParamSchema, body: AdminMarketPriceSnapshotUpdateSchema }),
  adminMarketPriceController.updateSnapshot,
);
router.delete(
  "/snapshots/:id",
  validate({ params: AdminIntIdParamSchema }),
  adminMarketPriceController.deleteSnapshot,
);

export { router as adminMarketPriceRoutes };
