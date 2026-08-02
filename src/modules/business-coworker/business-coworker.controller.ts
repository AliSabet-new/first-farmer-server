import { ApiResponse, catchAsync } from "@/core";
import { FileHelpers, fileHelpers, IMAGE_SIZES } from "@/common";
import uploadMiddleware from "@/core/middlewares/upload/upload.middleware";

import {
  businessCoworkerServiceInstance,
  BusinessCoworkerService,
} from "@modules/business-coworker/business-coworker.service";
import type {
  CreateBusinessCoworkerSchemaType,
  UpdateBusinessCoworkerSchemaType,
} from "@modules/business-coworker/business-coworker.dto";

export class BusinessCoworkerController {
  constructor(
    private readonly service: BusinessCoworkerService,
    private readonly files: FileHelpers,
  ) {}

  listPublic = catchAsync(async (req, res) => {
    const data = await this.service.listPublic(Number(req.params.id));
    res.json(ApiResponse.success(data));
  });

  listMine = catchAsync(async (req, res) => {
    const data = await this.service.listMine(req.userId!, Number(req.params.id));
    res.json(ApiResponse.success(data));
  });

  create = catchAsync<CreateBusinessCoworkerSchemaType>(async (req, res) => {
    const avatar = this.files.getFileByField(req, "avatar");
    const data = await this.service.create(
      req.userId!,
      Number(req.params.id),
      req.body,
      avatar?.path ?? null,
    );
    res.status(201).json(ApiResponse.success(data, "کشاورز همکار اضافه شد"));
  });

  update = catchAsync<UpdateBusinessCoworkerSchemaType>(async (req, res) => {
    const avatar = this.files.getFileByField(req, "avatar");
    const data = await this.service.update(
      req.userId!,
      Number(req.params.id),
      Number(req.params.coworkerId),
      req.body,
      avatar ? avatar.path : undefined,
    );
    res.json(ApiResponse.success(data, "کشاورز همکار به‌روزرسانی شد"));
  });

  remove = catchAsync(async (req, res) => {
    const data = await this.service.remove(
      req.userId!,
      Number(req.params.id),
      Number(req.params.coworkerId),
    );
    res.json(ApiResponse.success(data, "کشاورز همکار حذف شد"));
  });
}

export const businessCoworkerControllerInstance = new BusinessCoworkerController(
  businessCoworkerServiceInstance,
  fileHelpers,
);

export const businessCoworkerAvatarUpload = uploadMiddleware.fields(
  [
    {
      name: "avatar",
      maxCount: 1,
      destination: "./public/uploads/business-coworker",
      sharp: { format: "webp", quality: 80, resize: IMAGE_SIZES.SMALL },
    },
  ],
  {
    destination: "./public/uploads/business-coworker",
    maxFileSize: 8 * 1024 * 1024,
    allowedExtensions: uploadMiddleware.getExtensionPreset("images"),
    allowedMimeTypes: ["image/jpeg", "image/png", "image/gif", "image/webp"],
  },
);
