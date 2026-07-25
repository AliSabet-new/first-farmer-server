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
import type {
  CreateFeaturedTrustRequestSchemaType,
  CreateIdentityTrustVerificationSchemaType,
  CreateSpecialtyTrustVerificationSchemaType,
} from "@modules/business/supplier-trust.dto";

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

  getTrustSummary = catchAsync(async (req, res) => {
    const data = await this.trustService.getMineSummary(req.userId!, Number(req.params.id));
    res.json(ApiResponse.success(data));
  });

  getTrustVerification = catchAsync(async (req, res) => {
    const data = await this.trustService.getMineForBusiness(req.userId!, Number(req.params.id));
    res.json(ApiResponse.success(data));
  });

  createSpecialtyVerification = catchAsync(async (req, res) => {
    const docs = [
      ...this.files.getFilesByField(req, "documents"),
      ...this.files.getFilesByField(req, "specialtyDocuments"),
    ];
    const raw = req.body as Record<string, unknown>;
    const specialtyProfile =
      typeof raw.specialtyProfile === "string"
        ? (JSON.parse(raw.specialtyProfile) as Record<string, unknown>)
        : ((raw.specialtyProfile as Record<string, unknown>) ?? {});
    const offeredServices =
      typeof raw.offeredServices === "string"
        ? (JSON.parse(raw.offeredServices) as string[])
        : ((raw.offeredServices as string[]) ?? []);
    const social =
      typeof raw.social === "string"
        ? (JSON.parse(raw.social) as CreateSpecialtyTrustVerificationSchemaType["social"])
        : (raw.social as CreateSpecialtyTrustVerificationSchemaType["social"]);
    const documentKinds =
      typeof raw.documentKinds === "string"
        ? (JSON.parse(raw.documentKinds) as string[])
        : ((raw.documentKinds as string[]) ?? undefined);

    const data = await this.trustService.createSpecialty(
      req.userId!,
      Number(req.params.id),
      { specialtyProfile, offeredServices, social, documentKinds },
      docs,
    );
    res.status(201).json(ApiResponse.success(data, "اطلاعات تخصصی برای بررسی ارسال شد"));
  });

  createTrustVerification = catchAsync(async (req, res) => {
    const idCard =
      this.files.getFilesByField(req, "idCard")[0] ??
      this.files.getFilesByField(req, "photo")[0] ??
      null;
    const selfie = this.files.getFilesByField(req, "selfie")[0] ?? null;
    const extraDocs = this.files.getFilesByField(req, "documents");
    const body = req.body as CreateIdentityTrustVerificationSchemaType;
    const data = await this.trustService.createIdentity(
      req.userId!,
      Number(req.params.id),
      body.nationalId,
      {
        idCard,
        selfie,
        photo: this.files.getFilesByField(req, "photo")[0] ?? null,
        extraDocs,
        extraKinds: body.documentKinds,
      },
    );
    res.status(201).json(ApiResponse.success(data, "درخواست احراز هویت پیشرفته ثبت شد"));
  });

  createFeaturedRequest = catchAsync(async (req, res) => {
    const data = await this.trustService.createFeaturedRequest(
      req.userId!,
      Number(req.params.id),
      req.body as CreateFeaturedTrustRequestSchemaType,
    );
    res.status(201).json(ApiResponse.success(data, "درخواست ارزیابی منتخب ثبت شد"));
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
    { name: "idCard", maxCount: 1 },
    { name: "selfie", maxCount: 1 },
    { name: "documents", maxCount: 10 },
    { name: "specialtyDocuments", maxCount: 10 },
  ],
  {
    destination: "./public/uploads/supplier-trust",
    maxFileSize: 10 * 1024 * 1024,
    allowedExtensions: [
      ...uploadMiddleware.getExtensionPreset("images"),
      ".pdf",
    ],
    allowedMimeTypes: [
      "image/jpeg",
      "image/png",
      "image/gif",
      "image/webp",
      "application/pdf",
    ],
  },
);
