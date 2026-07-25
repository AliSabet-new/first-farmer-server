import { ApiResponse, catchAsync } from "@/core";
import { FileHelpers, fileHelpers } from "@/common";
import uploadMiddleware from "@/core/middlewares/upload/upload.middleware";

import { businessServiceInstance, BusinessService } from "@modules/business/business.service";
import type {
  BusinessPublicListQuerySchemaType,
  UpdateMyBusinessSchemaType,
} from "@modules/business/business.dto";
import {
  supplierTrustServiceInstance,
  SupplierTrustService,
} from "@modules/business/supplier-trust.service";

export class BusinessController {
  constructor(
    private readonly service: BusinessService,
    private readonly trustService: SupplierTrustService,
    private readonly files: FileHelpers,
  ) {}

  getMine = catchAsync(async (req, res) => {
    const data = await this.service.getMine(req.userId!);
    res.json(ApiResponse.success(data));
  });

  getMineById = catchAsync(async (req, res) => {
    const data = await this.service.getMineById(req.userId!, Number(req.params.id));
    res.json(ApiResponse.success(data));
  });

  updateMineById = catchAsync<UpdateMyBusinessSchemaType>(async (req, res) => {
    const data = await this.service.updateMineById(req.userId!, Number(req.params.id), req.body);
    res.json(ApiResponse.success(data, "کسب‌وکار به‌روزرسانی شد"));
  });

  getTrustVerification = catchAsync(async (req, res) => {
    const data = await this.trustService.getMineForBusiness(req.userId!, Number(req.params.id));
    res.json(ApiResponse.success(data));
  });

  createTrustVerification = catchAsync(async (req, res) => {
    const photos = this.files.getFilesByField(req, "photo");
    const legacyDocs = this.files.getFilesByField(req, "documents");
    const photo = photos[0] ?? legacyDocs[0] ?? null;
    const body = req.body as { nationalId: string };
    const data = await this.trustService.createForBusiness(
      req.userId!,
      Number(req.params.id),
      body.nationalId,
      photo,
    );
    res.status(201).json(ApiResponse.success(data, "درخواست احراز هویت ثبت شد"));
  });

  listPublic = catchAsync(async (req, res) => {
    const query = req.validatedQuery as BusinessPublicListQuerySchemaType;
    const result = await this.service.listPublicSuppliers(query);
    res.json(ApiResponse.success(result));
  });

  getPublicBySlug = catchAsync(async (req, res) => {
    const data = await this.service.getPublicBySlug(req.params.slug);
    res.json(ApiResponse.success(data));
  });
}

export const businessControllerInstance = new BusinessController(
  businessServiceInstance,
  supplierTrustServiceInstance,
  fileHelpers,
);

export const supplierTrustUpload = uploadMiddleware.fields(
  [
    { name: "photo", maxCount: 1 },
    { name: "documents", maxCount: 1 },
  ],
  {
    destination: "./public/uploads/supplier-trust",
    maxFileSize: 10 * 1024 * 1024,
    allowedExtensions: uploadMiddleware.getExtensionPreset("images"),
    allowedMimeTypes: ["image/jpeg", "image/png", "image/gif", "image/webp"],
  },
);
