import { FileHelpers, fileHelpers } from "@/common";
import { ApiResponse, catchAsync } from "@/core";
import uploadMiddleware from "@/core/middlewares/upload/upload.middleware";

import {
  supplierApplicationServiceInstance,
  SupplierApplicationService,
} from "@modules/supplier-application/supplier-application.service";
import type {
  CreateSupplierApplicationSchemaType,
  UpdateSupplierApplicationSchemaType,
} from "@modules/supplier-application/supplier-application.dto";

export class SupplierApplicationController {
  constructor(
    private readonly service: SupplierApplicationService,
    private readonly files: FileHelpers,
  ) {}

  getMine = catchAsync(async (req, res) => {
    const data = await this.service.getMine(req.userId!);
    res.json(ApiResponse.success(data));
  });

  listMine = catchAsync(async (req, res) => {
    const data = await this.service.listMine(req.userId!);
    res.json(ApiResponse.success(data));
  });

  create = catchAsync<CreateSupplierApplicationSchemaType>(async (req, res) => {
    const documents = this.files.getFilesByField(req, "documents");
    const data = await this.service.create(req.userId!, req.body, documents);
    res.status(201).json(ApiResponse.success(data, "درخواست تامین‌کننده ثبت شد"));
  });

  updateMine = catchAsync<UpdateSupplierApplicationSchemaType>(async (req, res) => {
    const documents = this.files.getFilesByField(req, "documents");
    const data = await this.service.updateMine(req.userId!, req.body, documents);
    res.json(ApiResponse.success(data, "درخواست با موفقیت ارسال مجدد شد"));
  });
}

export const supplierApplicationControllerInstance = new SupplierApplicationController(
  supplierApplicationServiceInstance,
  fileHelpers,
);

export const supplierDocsUpload = uploadMiddleware.multiple("documents", 10, {
  destination: "./public/uploads/supplier-docs",
  allowedExtensions: [...uploadMiddleware.getExtensionPreset("images"), ".pdf"],
  allowedMimeTypes: ["image/jpeg", "image/png", "image/gif", "image/webp", "application/pdf"],
}, {
  enabled: false,
});
