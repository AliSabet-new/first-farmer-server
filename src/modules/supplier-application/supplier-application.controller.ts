import { FileHelpers, fileHelpers, IMAGE_SIZES } from "@/common";
import { ApiResponse, catchAsync } from "@/core";
import uploadMiddleware from "@/core/middlewares/upload/upload.middleware";

import {
  supplierApplicationServiceInstance,
  SupplierApplicationService,
} from "@modules/supplier-application/supplier-application.service";
import type {
  CreateSupplierApplicationSchemaType,
  SupplierApplicationIdParamSchemaType,
  SupplierApplicationMineQuerySchemaType,
  UpdateSupplierApplicationSchemaType,
} from "@modules/supplier-application/supplier-application.dto";

export class SupplierApplicationController {
  constructor(
    private readonly service: SupplierApplicationService,
    private readonly files: FileHelpers,
  ) {}

  getMine = catchAsync<unknown, unknown, SupplierApplicationMineQuerySchemaType>(async (req, res) => {
    const data = await this.service.getMine(req.userId!, req.query.category, req.query.applicationId);
    res.json(ApiResponse.success(data));
  });

  listMine = catchAsync(async (req, res) => {
    const data = await this.service.listMine(req.userId!);
    res.json(ApiResponse.success(data));
  });

  create = catchAsync<CreateSupplierApplicationSchemaType>(async (req, res) => {
    const data = await this.service.create(req.userId!, req.body, {
      documents: this.files.getFilesByField(req, "documents"),
      gallery: this.files.getFilesByField(req, "gallery"),
      logo: this.files.getFileByField(req, "logo") ?? null,
      cover: this.files.getFileByField(req, "cover") ?? null,
    });
    res.status(201).json(ApiResponse.success(data, "درخواست با موفقیت ثبت شد"));
  });

  updateMine = catchAsync<UpdateSupplierApplicationSchemaType, SupplierApplicationIdParamSchemaType>(
    async (req, res) => {
      const applicationId = Number(req.params.id);
      const data = await this.service.updateMine(req.userId!, applicationId, req.body, {
        documents: this.files.getFilesByField(req, "documents"),
        gallery: this.files.getFilesByField(req, "gallery"),
        logo: this.files.getFileByField(req, "logo") ?? null,
        cover: this.files.getFileByField(req, "cover") ?? null,
      });
      res.json(ApiResponse.success(data, "درخواست با موفقیت ارسال مجدد شد"));
    },
  );
}

export const supplierApplicationControllerInstance = new SupplierApplicationController(
  supplierApplicationServiceInstance,
  fileHelpers,
);

/** Multipart: documents (PDF/images), gallery images, optional logo/cover. Video via /videos + videoPublicId. */
export const supplierDocsUpload = uploadMiddleware.fields(
  [
    { name: "documents", maxCount: 10, destination: "./public/uploads/supplier-docs" },
    {
      name: "gallery",
      maxCount: 12,
      destination: "./public/uploads/supplier-gallery",
      sharp: { format: "webp", quality: 82, resize: IMAGE_SIZES.LARGE },
    },
    {
      name: "logo",
      maxCount: 1,
      destination: "./public/uploads/supplier-logo",
      sharp: { format: "webp", quality: 80, resize: IMAGE_SIZES.SMALL },
    },
    {
      name: "cover",
      maxCount: 1,
      destination: "./public/uploads/supplier-cover",
      sharp: { format: "webp", quality: 82, resize: IMAGE_SIZES.LARGE },
    },
  ],
  {
    destination: "./public/uploads/supplier-docs",
    maxFileSize: 12 * 1024 * 1024,
    allowedExtensions: [...uploadMiddleware.getExtensionPreset("images"), ".pdf"],
    allowedMimeTypes: [
      "image/jpeg",
      "image/png",
      "image/gif",
      "image/webp",
      "application/pdf",
    ],
  },
);
