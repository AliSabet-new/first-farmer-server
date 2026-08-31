import type { NextFunction, Request, Response } from "express";

import { IMAGE_SIZES, FileHelpers, fileHelpers } from "@/common";
import { ApiResponse, catchAsync } from "@/core";
import uploadMiddleware from "@/core/middlewares/upload/upload.middleware";

import type {
  CreateBusinessCoworkerSchemaType,
  UpdateBusinessCoworkerSchemaType,
} from "@modules/business/business-coworker.dto";
import {
  BusinessCoworkerService,
  businessCoworkerServiceInstance,
} from "@modules/business/business-coworker.service";

export const businessCoworkerAvatarUpload = uploadMiddleware.fields(
  [{ name: "avatar", maxCount: 1 }],
  {
    destination: "./public/business-coworkers",
    allowedExtensions: uploadMiddleware.getExtensionPreset("images"),
  },
  { format: "webp", quality: 82, resize: IMAGE_SIZES.MEDIUM },
);

export const hydrateBusinessCoworkerBody = (req: Request, _res: Response, next: NextFunction) => {
  const body = req.body as Record<string, unknown> | undefined;
  if (!body) {
    next();
    return;
  }

  for (const key of ["phone", "specialty", "description"] as const) {
    if (body[key] === "") body[key] = null;
  }

  next();
};

export class BusinessCoworkerController {
  constructor(
    private readonly service: BusinessCoworkerService,
    private readonly files: FileHelpers,
  ) {}

  listPublic = catchAsync(async (req, res) => {
    const data = await this.service.listPublic(Number(req.params.businessId));
    res.json(ApiResponse.success(data));
  });

  listMine = catchAsync(async (req, res) => {
    const data = await this.service.listMine(req.userId!, Number(req.params.businessId));
    res.json(ApiResponse.success(data));
  });

  create = catchAsync<CreateBusinessCoworkerSchemaType>(async (req, res) => {
    const avatar = this.files.getFilesByField(req, "avatar")[0];
    const data = await this.service.create(
      req.userId!,
      Number(req.params.businessId),
      req.body,
      avatar?.path ?? null,
    );
    res.status(201).json(ApiResponse.success(data, "کشاورز همکار اضافه شد"));
  });

  update = catchAsync<UpdateBusinessCoworkerSchemaType>(async (req, res) => {
    const avatar = this.files.getFilesByField(req, "avatar")[0];
    const data = await this.service.update(
      req.userId!,
      Number(req.params.businessId),
      Number(req.params.coworkerId),
      req.body,
      avatar?.path,
    );
    res.json(ApiResponse.success(data, "به‌روزرسانی شد"));
  });

  remove = catchAsync(async (req, res) => {
    await this.service.remove(
      req.userId!,
      Number(req.params.businessId),
      Number(req.params.coworkerId),
    );
    res.json(ApiResponse.success(null, "حذف شد"));
  });
}

export const businessCoworkerControllerInstance = new BusinessCoworkerController(
  businessCoworkerServiceInstance,
  fileHelpers,
);
