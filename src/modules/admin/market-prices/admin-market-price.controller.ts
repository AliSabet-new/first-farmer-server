import { FileHelpers, fileHelpers, IMAGE_SIZES } from "@/common";
import { ApiResponse, catchAsync } from "@/core";
import uploadMiddleware from "@/core/middlewares/upload/upload.middleware";

import {
  AdminMarketPriceService,
  adminMarketPriceServiceInstance,
} from "@modules/admin/market-prices/admin-market-price.service";
import type {
  AdminLandingMarketPricesConfigType,
  AdminMarketPriceCommodityBodyType,
  AdminMarketPriceCommodityListQueryType,
  AdminMarketPriceCommodityUpdateType,
  AdminMarketPriceHubBodyType,
  AdminMarketPriceHubUpdateType,
  AdminMarketPriceSnapshotBodyType,
  AdminMarketPriceSnapshotListQueryType,
  AdminMarketPriceSnapshotUpdateType,
  AdminMarketPriceTrackedItemBodyType,
  AdminMarketPriceTrackedItemUpdateType,
  AdminMarketPriceVariantBodyType,
  AdminMarketPriceVariantUpdateType,
} from "@modules/admin/market-prices/admin-market-price.dto";

export class AdminMarketPriceController {
  constructor(
    private readonly service: AdminMarketPriceService,
    private readonly files: FileHelpers,
  ) {}

  getLandingConfig = catchAsync(async (_req, res) => {
    const data = await this.service.getLandingConfig();
    res.json(ApiResponse.success(data));
  });

  updateLandingConfig = catchAsync<AdminLandingMarketPricesConfigType>(async (req, res) => {
    const data = await this.service.updateLandingConfig(req.body, req.userId!);
    res.json(ApiResponse.success(data, "تنظیمات قیمت صفحه اصلی به‌روزرسانی شد"));
  });

  listHubs = catchAsync(async (_req, res) => {
    const data = await this.service.listHubs();
    res.json(ApiResponse.success(data));
  });

  getHub = catchAsync(async (req, res) => {
    const data = await this.service.getHub(Number(req.params.id));
    res.json(ApiResponse.success(data));
  });

  createHub = catchAsync<AdminMarketPriceHubBodyType>(async (req, res) => {
    const data = await this.service.createHub(req.body);
    res.status(201).json(ApiResponse.success(data, "میدان اضافه شد"));
  });

  updateHub = catchAsync<AdminMarketPriceHubUpdateType>(async (req, res) => {
    const data = await this.service.updateHub(Number(req.params.id), req.body);
    res.json(ApiResponse.success(data, "میدان به‌روزرسانی شد"));
  });

  deleteHub = catchAsync(async (req, res) => {
    const data = await this.service.deleteHub(Number(req.params.id));
    res.json(ApiResponse.success(data, "میدان حذف شد"));
  });

  listCommodities = catchAsync(async (req, res) => {
    const query = req.validatedQuery as AdminMarketPriceCommodityListQueryType;
    const data = await this.service.listCommodities(query);
    res.json(ApiResponse.success(data));
  });

  getCommodity = catchAsync(async (req, res) => {
    const data = await this.service.getCommodity(Number(req.params.id));
    res.json(ApiResponse.success(data));
  });

  createCommodity = catchAsync<AdminMarketPriceCommodityBodyType>(async (req, res) => {
    const icon = this.files.getFileByField(req, "icon")?.path;
    const data = await this.service.createCommodity(req.body, { icon });
    res.status(201).json(ApiResponse.success(data, "محصول قیمتی اضافه شد"));
  });

  updateCommodity = catchAsync<AdminMarketPriceCommodityUpdateType>(async (req, res) => {
    const icon = this.files.getFileByField(req, "icon")?.path;
    const data = await this.service.updateCommodity(Number(req.params.id), req.body, { icon });
    res.json(ApiResponse.success(data, "محصول قیمتی به‌روزرسانی شد"));
  });

  deleteCommodity = catchAsync(async (req, res) => {
    const data = await this.service.deleteCommodity(Number(req.params.id));
    res.json(ApiResponse.success(data, "محصول قیمتی حذف شد"));
  });

  createVariant = catchAsync<AdminMarketPriceVariantBodyType>(async (req, res) => {
    const data = await this.service.createVariant(req.body);
    res.status(201).json(ApiResponse.success(data, "واریانت اضافه شد"));
  });

  updateVariant = catchAsync<AdminMarketPriceVariantUpdateType>(async (req, res) => {
    const data = await this.service.updateVariant(Number(req.params.id), req.body);
    res.json(ApiResponse.success(data, "واریانت به‌روزرسانی شد"));
  });

  deleteVariant = catchAsync(async (req, res) => {
    const data = await this.service.deleteVariant(Number(req.params.id));
    res.json(ApiResponse.success(data, "واریانت حذف شد"));
  });

  listTrackedItems = catchAsync(async (req, res) => {
    const data = await this.service.listTrackedItems(Number(req.params.hubId));
    res.json(ApiResponse.success(data));
  });

  createTrackedItem = catchAsync<AdminMarketPriceTrackedItemBodyType>(async (req, res) => {
    const data = await this.service.createTrackedItem(Number(req.params.hubId), req.body);
    res.status(201).json(ApiResponse.success(data, "محصول به میدان اضافه شد"));
  });

  updateTrackedItem = catchAsync<AdminMarketPriceTrackedItemUpdateType>(async (req, res) => {
    const data = await this.service.updateTrackedItem(Number(req.params.id), req.body);
    res.json(ApiResponse.success(data, "محصول میدان به‌روزرسانی شد"));
  });

  deleteTrackedItem = catchAsync(async (req, res) => {
    const data = await this.service.deleteTrackedItem(Number(req.params.id));
    res.json(ApiResponse.success(data, "محصول از میدان حذف شد"));
  });

  listSnapshots = catchAsync(async (req, res) => {
    const query = req.validatedQuery as AdminMarketPriceSnapshotListQueryType;
    const data = await this.service.listSnapshots(query);
    res.json(ApiResponse.success(data));
  });

  upsertSnapshot = catchAsync<AdminMarketPriceSnapshotBodyType>(async (req, res) => {
    const data = await this.service.upsertSnapshot(req.body, req.userId);
    res.json(ApiResponse.success(data, "قیمت ثبت شد"));
  });

  updateSnapshot = catchAsync<AdminMarketPriceSnapshotUpdateType>(async (req, res) => {
    const data = await this.service.updateSnapshot(Number(req.params.id), req.body);
    res.json(ApiResponse.success(data, "قیمت به‌روزرسانی شد"));
  });

  deleteSnapshot = catchAsync(async (req, res) => {
    const data = await this.service.deleteSnapshot(Number(req.params.id));
    res.json(ApiResponse.success(data, "قیمت حذف شد"));
  });
}

export const adminMarketPriceController = new AdminMarketPriceController(
  adminMarketPriceServiceInstance,
  fileHelpers,
);

export const adminMarketPriceCommodityIconUpload = uploadMiddleware.single(
  "icon",
  {
    destination: "./public/price-commodities",
    allowedExtensions: uploadMiddleware.getExtensionPreset("images"),
  },
  { format: "webp", quality: 85, resize: IMAGE_SIZES.SMALL },
);
