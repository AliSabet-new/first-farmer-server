import { FileHelpers, fileHelpers } from "@/common";
import { ApiResponse, catchAsync } from "@/core";
import uploadMiddleware from "@/core/middlewares/upload/upload.middleware";
import type { GoodsBusinessKind } from "@/config/schema/enums";

import { supplyRequestServiceInstance, SupplyRequestService } from "@modules/supply/supply-request.service";
import { supplyContractServiceInstance, SupplyContractService } from "@modules/supply/supply-contract.service";
import { supplyPromotionServiceInstance, SupplyPromotionService } from "@modules/supply/supply-promotion.service";
import { supplyRfpCreditsServiceInstance, SupplyRfpCreditsService } from "@modules/supply/supply-rfp-credits.service";
import type {
  AcceptSupplyBidSchemaType,
  AdminSupplyRequestListQuerySchemaType,
  AdminSupplyRequestReviewSchemaType,
  CreatePriceInquirySchemaType,
  CreateSupplyBidSchemaType,
  CreateSupplyRequestSchemaType,
  PatchSupplyOrderSchemaType,
  SupplyMineQuerySchemaType,
  SupplyOrdersMineQuerySchemaType,
  UpdateSupplyBidSchemaType,
} from "@modules/supply/supply-request.dto";
import type { SupplyContractPayBodyType } from "@modules/supply/supply-contract.dto";
import type {
  SupplyBidSlotPackType,
  SupplyPromotionTierPurchaseType,
  SupplyRfpPackPurchaseType,
} from "@modules/supply/supply-promotion.dto";

export class SupplyRequestController {
  constructor(
    private readonly service: SupplyRequestService,
    private readonly contract: SupplyContractService,
    private readonly promotion: SupplyPromotionService,
    private readonly rfpCredits: SupplyRfpCreditsService,
    private readonly files: FileHelpers,
    private readonly kind: GoodsBusinessKind,
  ) {}

  createRequest = catchAsync<CreateSupplyRequestSchemaType>(async (req, res) => {
    const data = await this.service.createRequest(req.userId!, this.kind, req.body, req.file ?? null);
    res.status(201).json(ApiResponse.success(data, "درخواست تامین ثبت شد"));
  });

  createPriceInquiry = catchAsync<CreatePriceInquirySchemaType>(async (req, res) => {
    const data = await this.service.createPriceInquiry(req.userId!, this.kind, req.body, req.file ?? null);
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
    res.json(ApiResponse.success(data, deleted ? "استعلام حذف شد" : "درخواست لغو شد"));
  });

  deletePriceInquiry = catchAsync(async (req, res) => {
    const data = await this.service.deletePriceInquiry(req.userId!, this.kind, Number(req.params.id));
    res.json(ApiResponse.success(data, "استعلام حذف شد"));
  });

  createBid = catchAsync<CreateSupplyBidSchemaType>(async (req, res) => {
    const media = this.files.getFilesByField(req, "media").map((f) => f.path);
    const data = await this.service.createBid(req.userId!, this.kind, Number(req.params.id), req.body, media);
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

  startOrderConversation = catchAsync(async (req, res) => {
    const data = await this.service.startOrderConversation(req.userId!, this.kind, Number(req.params.id));
    res.json(ApiResponse.success(data, "گفتگو آماده است"));
  });

  patchOrder = catchAsync<PatchSupplyOrderSchemaType>(async (req, res) => {
    const data = await this.service.patchOrder(req.userId!, this.kind, Number(req.params.id), req.body);
    res.json(ApiResponse.success(data));
  });

  listMyOrders = catchAsync(async (req, res) => {
    const query = req.validatedQuery as SupplyOrdersMineQuerySchemaType;
    const data = await this.service.listMyOrders(req.userId!, this.kind, query);
    res.json(ApiResponse.success(data));
  });

  getMyOrder = catchAsync(async (req, res) => {
    const data = await this.service.getMyOrder(req.userId!, this.kind, Number(req.params.id));
    res.json(ApiResponse.success(data));
  });

  getOrderPaymentQuote = catchAsync(async (req, res) => {
    const data = await this.contract.getPaymentQuote(req.userId!, this.kind, Number(req.params.id));
    res.json(ApiResponse.success(data));
  });

  payOrderInitial = catchAsync<SupplyContractPayBodyType>(async (req, res) => {
    const data = await this.contract.payInitial(
      req.userId!,
      this.kind,
      Number(req.params.id),
      req.body.returnPath,
      req.get("x-target"),
    );
    res.json(ApiResponse.success(data));
  });

  payOrderFinal = catchAsync<SupplyContractPayBodyType>(async (req, res) => {
    const data = await this.contract.payFinal(
      req.userId!,
      this.kind,
      Number(req.params.id),
      req.body.returnPath,
      req.get("x-target"),
    );
    res.json(ApiResponse.success(data));
  });

  markOrderDelivered = catchAsync(async (req, res) => {
    const data = await this.contract.markDelivered(req.userId!, this.kind, Number(req.params.id));
    res.json(ApiResponse.success(data, "تحویل ثبت شد"));
  });

  getPromotionFees = catchAsync(async (_req, res) => {
    const data = await this.promotion.getPromotionFees();
    res.json(ApiResponse.success(data));
  });

  promoteRequest = catchAsync<SupplyPromotionTierPurchaseType>(async (req, res) => {
    const data = await this.promotion.purchasePromotion(
      req.userId!,
      this.kind,
      Number(req.params.id),
      req.body,
      req.get("x-target"),
    );
    res.json(ApiResponse.success(data, "ارتقای درخواست ثبت شد"));
  });

  purchaseBidSlots = catchAsync<SupplyBidSlotPackType>(async (req, res) => {
    const data = await this.promotion.purchaseBidSlots(
      req.userId!,
      this.kind,
      Number(req.params.id),
      req.body,
      req.get("x-target"),
    );
    res.json(ApiResponse.success(data, "ظرفیت پیشنهاد افزایش یافت"));
  });

  getRfpCredits = catchAsync(async (req, res) => {
    const data = await this.rfpCredits.getMyQuota(req.userId!, this.kind);
    res.json(ApiResponse.success(data));
  });

  purchaseRfpPack = catchAsync<SupplyRfpPackPurchaseType>(async (req, res) => {
    const data = await this.rfpCredits.purchasePack(req.userId!, this.kind, req.body, req.get("x-target"));
    res.json(ApiResponse.success(data, "بسته سهمیه خریداری شد"));
  });

  adminList = catchAsync(async (req, res) => {
    const query = req.validatedQuery as AdminSupplyRequestListQuerySchemaType;
    const data = await this.service.adminList(this.kind, query);
    res.json(ApiResponse.success(data));
  });

  adminGet = catchAsync(async (req, res) => {
    const data = await this.service.adminGet(this.kind, Number(req.params.id));
    res.json(ApiResponse.success(data));
  });

  adminReview = catchAsync<AdminSupplyRequestReviewSchemaType>(async (req, res) => {
    const data = await this.service.adminReview(this.kind, Number(req.params.id), req.body);
    res.json(ApiResponse.success(data, "بررسی انجام شد"));
  });
}

export const productSupplyControllerInstance = new SupplyRequestController(
  supplyRequestServiceInstance,
  supplyContractServiceInstance,
  supplyPromotionServiceInstance,
  supplyRfpCreditsServiceInstance,
  fileHelpers,
  "PRODUCT",
);
export const inputsSupplyControllerInstance = new SupplyRequestController(
  supplyRequestServiceInstance,
  supplyContractServiceInstance,
  supplyPromotionServiceInstance,
  supplyRfpCreditsServiceInstance,
  fileHelpers,
  "INPUTS",
);
export const equipmentSupplyControllerInstance = new SupplyRequestController(
  supplyRequestServiceInstance,
  supplyContractServiceInstance,
  supplyPromotionServiceInstance,
  supplyRfpCreditsServiceInstance,
  fileHelpers,
  "EQUIPMENT",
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
