import { FileHelpers, fileHelpers, IMAGE_SIZES } from "@/common";
import { ApiResponse, catchAsync } from "@/core";
import uploadMiddleware from "@/core/middlewares/upload/upload.middleware";
import type { GoodsBusinessKind } from "@/config/schema/enums";

import { renderBuyRedirectPage } from "@modules/supply/buy-redirect-page";
import { supplierListingServiceInstance, SupplierListingService } from "@modules/supply/supplier-listing.service";
import type {
  AdminCreateSupplierListingSchemaType,
  AdminSupplierListingListQuerySchemaType,
  AdminSupplierListingReviewSchemaType,
  CreateSupplierListingSchemaType,
  SupplierListingMineQuerySchemaType,
  UpdateSupplierListingSchemaType,
} from "@modules/supply/supplier-listing.dto";
import type { CreateSupplierListingReviewSchemaType } from "@modules/supply/supplier-listing-review.dto";

export class SupplierListingController {
  constructor(
    private readonly service: SupplierListingService,
    private readonly files: FileHelpers,
    private readonly kind: GoodsBusinessKind,
  ) {}

  listMine = catchAsync(async (req, res) => {
    const query = req.validatedQuery as SupplierListingMineQuerySchemaType;
    const data = await this.service.listMine(req.userId!, this.kind, query);
    res.json(ApiResponse.success(data));
  });

  getMine = catchAsync(async (req, res) => {
    const data = await this.service.getMine(req.userId!, this.kind, Number(req.params.id));
    res.json(ApiResponse.success(data));
  });

  getPublic = catchAsync(async (req, res) => {
    const query = req.query as { slug?: string };
    const data = await this.service.getPublic(this.kind, Number(req.params.id), query.slug);
    res.json(ApiResponse.success(data));
  });

  redirectBuy = catchAsync(async (req, res) => {
    const target = await this.service.buyRedirectTarget(this.kind, Number(req.params.id));
    res
      .status(200)
      .set("Cache-Control", "no-store")
      .type("html")
      .send(renderBuyRedirectPage(target));
  });

  listReviews = catchAsync(async (req, res) => {
    const data = await this.service.listPublicReviews(this.kind, Number(req.params.id));
    res.json(ApiResponse.success(data));
  });

  createReview = catchAsync<CreateSupplierListingReviewSchemaType>(async (req, res) => {
    const data = await this.service.createPublicReview(req.userId!, this.kind, Number(req.params.id), req.body);
    res.status(201).json(ApiResponse.success(data, "نظر شما ثبت شد و پس از تأیید نمایش داده می‌شود"));
  });

  create = catchAsync<CreateSupplierListingSchemaType>(async (req, res) => {
    const media = this.files.getFilesByField(req, "media").map((f) => f.path);
    const data = await this.service.create(req.userId!, this.kind, req.body, media);
    const message =
      this.kind === "INPUTS"
        ? "نهاده ثبت شد و پس از تأیید ادمین در پروفایل نمایش داده می‌شود"
        : this.kind === "EQUIPMENT"
          ? "تجهیزات ثبت شد و پس از تأیید ادمین در پروفایل نمایش داده می‌شود"
          : "محصول ثبت شد و پس از تأیید ادمین در پروفایل نمایش داده می‌شود";
    res.status(201).json(ApiResponse.success(data, message));
  });

  adminCreate = catchAsync<AdminCreateSupplierListingSchemaType>(async (req, res) => {
    const media = this.files.getFilesByField(req, "media").map((f) => f.path);
    const data = await this.service.adminCreate(req.userId!, this.kind, req.body, media);
    const message =
      this.kind === "INPUTS"
        ? "نهاده برای تأمین‌کننده ثبت شد"
        : this.kind === "EQUIPMENT"
          ? "تجهیزات برای تأمین‌کننده ثبت شد"
          : "محصول برای تأمین‌کننده ثبت شد";
    res.status(201).json(ApiResponse.success(data, message));
  });

  adminList = catchAsync(async (req, res) => {
    const query = req.validatedQuery as AdminSupplierListingListQuerySchemaType;
    const data = await this.service.adminList(this.kind, query);
    res.json(ApiResponse.success(data));
  });

  adminGet = catchAsync(async (req, res) => {
    const data = await this.service.adminGet(this.kind, Number(req.params.id));
    res.json(ApiResponse.success(data));
  });

  adminUpdate = catchAsync<UpdateSupplierListingSchemaType>(async (req, res) => {
    const mediaFiles = this.files.getFilesByField(req, "media");
    const media = mediaFiles.length > 0 ? mediaFiles.map((f) => f.path) : undefined;
    const data = await this.service.adminUpdate(req.userId!, this.kind, Number(req.params.id), req.body, media);
    res.json(ApiResponse.success(data, "آگهی به‌روزرسانی شد"));
  });

  adminReview = catchAsync<AdminSupplierListingReviewSchemaType>(async (req, res) => {
    const data = await this.service.adminReview(this.kind, Number(req.params.id), req.body);
    const message =
      req.body.approvalStatus === "APPROVED"
        ? "آگهی تأیید و در پروفایل تأمین‌کننده منتشر شد"
        : req.body.approvalStatus === "REJECTED"
          ? "آگهی رد شد"
          : "وضعیت بررسی به‌روزرسانی شد";
    res.json(ApiResponse.success(data, message));
  });

  update = catchAsync<UpdateSupplierListingSchemaType>(async (req, res) => {
    const mediaFiles = this.files.getFilesByField(req, "media");
    const media = mediaFiles.length > 0 ? mediaFiles.map((f) => f.path) : undefined;
    const data = await this.service.update(req.userId!, this.kind, Number(req.params.id), req.body, media);
    const message =
      this.kind === "INPUTS"
        ? "نهاده به‌روزرسانی شد و دوباره در انتظار تأیید است"
        : this.kind === "EQUIPMENT"
          ? "تجهیزات به‌روزرسانی شد و دوباره در انتظار تأیید است"
          : "محصول به‌روزرسانی شد و دوباره در انتظار تأیید است";
    res.json(ApiResponse.success(data, message));
  });

  remove = catchAsync(async (req, res) => {
    const data = await this.service.remove(req.userId!, this.kind, Number(req.params.id));
    const message = this.kind === "INPUTS" ? "نهاده حذف شد" : this.kind === "EQUIPMENT" ? "تجهیزات حذف شد" : "محصول حذف شد";
    res.json(ApiResponse.success(data, message));
  });
}

export const productListingControllerInstance = new SupplierListingController(
  supplierListingServiceInstance,
  fileHelpers,
  "PRODUCT",
);
export const inputsListingControllerInstance = new SupplierListingController(
  supplierListingServiceInstance,
  fileHelpers,
  "INPUTS",
);
export const equipmentListingControllerInstance = new SupplierListingController(
  supplierListingServiceInstance,
  fileHelpers,
  "EQUIPMENT",
);

export const supplierListingMediaUpload = uploadMiddleware.multiple(
  "media",
  10,
  {
    destination: "./public/business-listings",
    allowedExtensions: uploadMiddleware.getExtensionPreset("images"),
  },
  { format: "webp", quality: 82, resize: IMAGE_SIZES.LARGE },
);
