import { FileHelpers, fileHelpers, IMAGE_SIZES } from "@/common";
import { ApiResponse, catchAsync } from "@/core";
import uploadMiddleware from "@/core/middlewares/upload/upload.middleware";

import { marketplaceServiceInstance, MarketplaceService } from "@modules/marketplace/marketplace.service";
import type {
  CreateMarketplaceProposalSchemaType,
  CreateMarketplaceRequestSchemaType,
  CreatePriceInquirySchemaType,
  ListMarketplaceRequestsQuerySchemaType,
  ListMyOrdersQuerySchemaType,
  UpdateMarketplaceOrderStatusSchemaType,
} from "@modules/marketplace/marketplace.dto";

export class MarketplaceController {
  constructor(
    private readonly service: MarketplaceService,
    private readonly files: FileHelpers,
  ) {}

  createRequest = catchAsync<CreateMarketplaceRequestSchemaType>(async (req, res) => {
    const referenceImagePath = this.files.getFileByField(req, "referenceImage")?.path ?? null;
    const data = await this.service.createRequest(req.userId!, req.body, referenceImagePath);
    res.status(201).json(ApiResponse.success(data, "درخواست بازار ثبت شد"));
  });

  createPriceInquiry = catchAsync<CreatePriceInquirySchemaType>(async (req, res) => {
    const referenceImagePath = this.files.getFileByField(req, "referenceImage")?.path ?? null;
    const data = await this.service.createPriceInquiry(req.userId!, req.body, referenceImagePath);
    res.status(201).json(ApiResponse.success(data, "استعلام قیمت ثبت شد"));
  });

  listMyRequests = catchAsync<unknown, unknown, ListMarketplaceRequestsQuerySchemaType>(async (req, res) => {
    const kind = req.query.kind === "PRICE_INQUIRY" ? "PRICE_INQUIRY" : "PRODUCT";
    const data = await this.service.listMyRequests(req.userId!, kind);
    res.json(ApiResponse.success(data));
  });

  listIncomingRequests = catchAsync<unknown, unknown, ListMarketplaceRequestsQuerySchemaType>(
    async (req, res) => {
      const kind = req.query.kind === "PRICE_INQUIRY" ? "PRICE_INQUIRY" : "PRODUCT";
      const data = await this.service.listIncomingRequests(req.userId!, kind);
      res.json(ApiResponse.success(data));
    },
  );

  getPriceInquiryUnreadCounts = catchAsync(async (req, res) => {
    const data = await this.service.getPriceInquiryUnreadCounts(req.userId!);
    res.json(ApiResponse.success(data));
  });

  getRequest = catchAsync(async (req, res) => {
    const data = await this.service.getRequest(req.userId!, Number(req.params.id));
    res.json(ApiResponse.success(data));
  });

  cancelRequest = catchAsync(async (req, res) => {
    const data = await this.service.cancelRequest(req.userId!, Number(req.params.id));
    res.json(ApiResponse.success(data, "درخواست لغو شد"));
  });

  deletePriceInquiry = catchAsync(async (req, res) => {
    const data = await this.service.deletePriceInquiry(req.userId!, Number(req.params.id));
    res.json(ApiResponse.success(data, "استعلام حذف شد"));
  });

  createProposal = catchAsync<CreateMarketplaceProposalSchemaType>(async (req, res) => {
    const data = await this.service.createProposal(req.userId!, Number(req.params.id), req.body);
    res.status(201).json(ApiResponse.success(data, "پیشنهاد ثبت شد"));
  });

  listProposals = catchAsync(async (req, res) => {
    const data = await this.service.listProposals(req.userId!, Number(req.params.id));
    res.json(ApiResponse.success(data));
  });

  acceptProposal = catchAsync(async (req, res) => {
    const data = await this.service.acceptProposal(req.userId!, Number(req.params.id));
    res.json(ApiResponse.success(data, "پیشنهاد پذیرفته شد"));
  });

  listMyOrders = catchAsync<unknown, unknown, ListMyOrdersQuerySchemaType>(async (req, res) => {
    const role = req.query.role === "supplier" ? "SUPPLIER" : req.query.role === "buyer" ? "BUYER" : undefined;
    const data = await this.service.listMyOrders(req.userId!, role);
    res.json(ApiResponse.success(data));
  });

  getOrder = catchAsync(async (req, res) => {
    const data = await this.service.getOrder(req.userId!, Number(req.params.id));
    res.json(ApiResponse.success(data));
  });

  updateOrderStatus = catchAsync<UpdateMarketplaceOrderStatusSchemaType>(async (req, res) => {
    const data = await this.service.updateOrderStatus(req.userId!, Number(req.params.id), req.body.status);
    res.json(ApiResponse.success(data, "وضعیت سفارش به‌روز شد"));
  });
}

export const marketplaceControllerInstance = new MarketplaceController(marketplaceServiceInstance, fileHelpers);

export const marketplaceRequestImageUpload = uploadMiddleware.single(
  "referenceImage",
  {
    destination: "./public/marketplace-requests",
    allowedExtensions: uploadMiddleware.getExtensionPreset("images"),
  },
  { format: "webp", quality: 82, resize: IMAGE_SIZES.LARGE },
);
