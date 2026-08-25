import { FileHelpers, fileHelpers } from "@/common";
import { ApiResponse, catchAsync } from "@/core";
import uploadMiddleware from "@/core/middlewares/upload/upload.middleware";
import type { BusinessKind } from "@/config/schema/enums";

import { supplyRequestServiceInstance, SupplyRequestService } from "@modules/supply/supply-request.service";
import type {
  AcceptSupplyBidSchemaType,
  AdminSupplyRequestListQuerySchemaType,
  AdminSupplyRequestReviewSchemaType,
  CreatePriceInquirySchemaType,
  CreateSupplyBidSchemaType,
  CreateSupplyRequestSchemaType,
  PatchSupplyOrderSchemaType,
  SupplyMineQuerySchemaType,
  UpdateSupplyBidSchemaType,
} from "@modules/supply/supply-request.dto";

export class SupplyRequestController {
  constructor(
    private readonly service: SupplyRequestService,
    private readonly files: FileHelpers,
    private readonly kind: BusinessKind,
  ) {}

  createRequest = catchAsync<CreateSupplyRequestSchemaType>(async (req, res) => {
    const data = await this.service.createRequest(req.userId!, this.kind, req.body);
    res.status(201).json(ApiResponse.success(data, "درخواست تامین ثبت شد"));
  });

  createPriceInquiry = catchAsync<CreatePriceInquirySchemaType>(async (req, res) => {
    const data = await this.service.createPriceInquiry(
      req.userId!,
      this.kind,
      req.body,
      req.file ?? null,
    );
    res.status(201).json(ApiResponse.success(data, "استعلام قیمت ارسال شد"));
  });

  listMine = catchAsync(async (req, res) => {
    const query = req.validatedQuery as SupplyMineQuerySchemaType;
    const data = await this.service.listMineAsRequester(req.userId!, this.kind, query);
    res.json(ApiResponse.success(data));
  });

  listInbox = catchAsync(async (req, res) => {
    const query = req.validatedQuery as SupplyMineQuerySchemaType;
    const data = await this.service.listInbox(req.userId!, this.kind, query);
    res.json(ApiResponse.success(data));
  });

  getRequest = catchAsync(async (req, res) => {
    const data = await this.service.getRequestForUser(req.userId!, this.kind, Number(req.params.id));
    res.json(ApiResponse.success(data));
  });

  priceInquiryUnreadCount = catchAsync(async (req, res) => {
    const data = await this.service.getPriceInquiryUnreadCounts(req.userId!);
    res.json(ApiResponse.success(data));
  });

  cancelRequest = catchAsync(async (req, res) => {
    const data = await this.service.cancelRequest(req.userId!, this.kind, Number(req.params.id));
    const deleted = Boolean((data as { deleted?: boolean }).deleted);
    res.json(
      ApiResponse.success(data, deleted ? "استعلام حذف شد" : "درخواست لغو شد"),
    );
  });

  deletePriceInquiry = catchAsync(async (req, res) => {
    const data = await this.service.deletePriceInquiry(
      req.userId!,
      this.kind,
      Number(req.params.id),
    );
    res.json(ApiResponse.success(data, "استعلام حذف شد"));
  });

  createBid = catchAsync<CreateSupplyBidSchemaType>(async (req, res) => {
    const media = this.files.getFilesByField(req, "media").map((f) => f.path);
    const data = await this.service.createBid(
      req.userId!,
      this.kind,
      Number(req.params.id),
      req.body,
      media,
    );
    res.status(201).json(ApiResponse.success(data, "پیشنهاد ثبت شد"));
  });

  acceptBid = catchAsync<AcceptSupplyBidSchemaType>(async (req, res) => {
    const data = await this.service.acceptBid(req.userId!, this.kind, Number(req.params.id), req.body.bidId);
    res.json(ApiResponse.success(data, "پیشنهاد پذیرفته شد"));
  });

  updateBid = catchAsync<UpdateSupplyBidSchemaType>(async (req, res) => {
    const data = await this.service.updateBid(req.userId!, this.kind, Number(req.params.id), req.body);
    res.json(ApiResponse.success(data, "پیشنهاد به‌روزرسانی شد"));
  });

  withdrawBid = catchAsync(async (req, res) => {
    const data = await this.service.withdrawBid(req.userId!, this.kind, Number(req.params.id));
    res.json(ApiResponse.success(data, "پیشنهاد پس گرفته شد"));
  });

  patchOrder = catchAsync<PatchSupplyOrderSchemaType>(async (req, res) => {
    const data = await this.service.patchOrder(req.userId!, this.kind, Number(req.params.id), req.body);
    res.json(ApiResponse.success(data));
  });

  adminList = catchAsync(async (req, res) => {
    const query = req.validatedQuery as AdminSupplyRequestListQuerySchemaType;
    const data = await this.service.adminList(this.kind, query);
    res.json(ApiResponse.success(data));
  });

  adminReview = catchAsync<AdminSupplyRequestReviewSchemaType>(async (req, res) => {
    const data = await this.service.adminReview(this.kind, Number(req.params.id), req.body);
    res.json(ApiResponse.success(data, "بررسی انجام شد"));
  });
}

export const productSupplyControllerInstance = new SupplyRequestController(
  supplyRequestServiceInstance,
  fileHelpers,
  "PRODUCT",
);
export const inputsSupplyControllerInstance = new SupplyRequestController(
  supplyRequestServiceInstance,
  fileHelpers,
  "INPUTS",
);

export const priceInquiryImageUpload = uploadMiddleware.single(
  "referenceImage",
  {
    destination: "./public/supply-requests",
    allowedExtensions: uploadMiddleware.getExtensionPreset("images"),
    maxFileSize: 8 * 1024 * 1024,
  },
  { format: "webp", quality: 82 },
);

export const supplyBidMediaUpload = uploadMiddleware.multiple(
  "media",
  5,
  {
    destination: "./public/supply-bids",
    allowedExtensions: uploadMiddleware.getExtensionPreset("images"),
    maxFileSize: 8 * 1024 * 1024,
  },
  { format: "webp", quality: 82 },
);
