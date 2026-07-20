import { FileHelpers, fileHelpers, IMAGE_SIZES } from "@/common";
import { ApiResponse, catchAsync } from "@/core";
import uploadMiddleware from "@/core/middlewares/upload/upload.middleware";

import { equipmentServiceInstance, EquipmentService } from "@modules/equipment/equipment.service";
import type {
  CreateEquipmentOfferingSchemaType,
  CreateEquipmentQuoteSchemaType,
  CreateEquipmentRequestSchemaType,
  EquipmentFeedQuerySchemaType,
  EquipmentMarkersQuerySchemaType,
  UpdateEquipmentOfferingSchemaType,
  UpdateEquipmentOrderStatusSchemaType,
} from "@modules/equipment/equipment.dto";

export class EquipmentController {
  constructor(
    private readonly service: EquipmentService,
    private readonly files: FileHelpers,
  ) {}

  listFeed = catchAsync(async (req, res) => {
    const query = req.validatedQuery as EquipmentFeedQuerySchemaType;
    const data = await this.service.listFeed(query);
    res.json(ApiResponse.success(data, "فهرست ماشین‌آلات"));
  });

  listMarkers = catchAsync(async (req, res) => {
    const query = req.validatedQuery as EquipmentMarkersQuerySchemaType;
    const data = await this.service.listMarkers(query);
    res.json(ApiResponse.success(data, "نشان‌های نقشه ماشین‌آلات"));
  });

  getPublic = catchAsync(async (req, res) => {
    const latitude = req.query.latitude != null ? Number(req.query.latitude) : undefined;
    const longitude = req.query.longitude != null ? Number(req.query.longitude) : undefined;
    const data = await this.service.getPublic(Number(req.params.id), latitude, longitude);
    res.json(ApiResponse.success(data, "جزئیات ماشین"));
  });

  listByBusiness = catchAsync(async (req, res) => {
    const data = await this.service.listByBusiness(Number(req.params.businessId));
    res.json(ApiResponse.success(data));
  });

  listMine = catchAsync(async (req, res) => {
    const businessId = req.query.businessId != null ? Number(req.query.businessId) : undefined;
    const data = await this.service.listMine(req.userId!, businessId);
    res.json(ApiResponse.success(data));
  });

  create = catchAsync<CreateEquipmentOfferingSchemaType>(async (req, res) => {
    const files = this.files.getFilesByField(req, "images");
    const data = await this.service.create(req.userId!, req.body, files);
    res.status(201).json(ApiResponse.success(data, "ماشین با موفقیت ثبت شد"));
  });

  update = catchAsync<UpdateEquipmentOfferingSchemaType>(async (req, res) => {
    const files = this.files.getFilesByField(req, "images");
    const data = await this.service.update(req.userId!, Number(req.params.id), req.body, files);
    res.json(ApiResponse.success(data, "ماشین به‌روزرسانی شد"));
  });

  remove = catchAsync(async (req, res) => {
    const data = await this.service.remove(req.userId!, Number(req.params.id));
    res.json(ApiResponse.success(data, "ماشین حذف شد"));
  });

  createRequest = catchAsync<CreateEquipmentRequestSchemaType>(async (req, res) => {
    const data = await this.service.createRequest(req.userId!, req.body);
    res.status(201).json(ApiResponse.success(data, "درخواست ماشین ثبت شد"));
  });

  listMyRequests = catchAsync(async (req, res) => {
    const data = await this.service.listMyRequests(req.userId!);
    res.json(ApiResponse.success(data));
  });

  listIncomingRequests = catchAsync(async (req, res) => {
    const data = await this.service.listIncomingRequests(req.userId!);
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

  createQuote = catchAsync<CreateEquipmentQuoteSchemaType>(async (req, res) => {
    const data = await this.service.createQuote(req.userId!, Number(req.params.id), req.body);
    res.status(201).json(ApiResponse.success(data, "پیشنهاد ثبت شد"));
  });

  acceptQuote = catchAsync(async (req, res) => {
    const data = await this.service.acceptQuote(req.userId!, Number(req.params.id));
    res.json(ApiResponse.success(data, "پیشنهاد پذیرفته شد"));
  });

  rejectQuote = catchAsync(async (req, res) => {
    const data = await this.service.rejectQuote(req.userId!, Number(req.params.id));
    res.json(ApiResponse.success(data, "پیشنهاد رد شد"));
  });

  withdrawQuote = catchAsync(async (req, res) => {
    const data = await this.service.withdrawQuote(req.userId!, Number(req.params.id));
    res.json(ApiResponse.success(data, "پیشنهاد پس گرفته شد"));
  });

  listMyOrders = catchAsync(async (req, res) => {
    const data = await this.service.listMyOrders(req.userId!);
    res.json(ApiResponse.success(data));
  });

  updateOrderStatus = catchAsync<UpdateEquipmentOrderStatusSchemaType>(async (req, res) => {
    const data = await this.service.updateOrderStatus(req.userId!, Number(req.params.id), req.body.status);
    res.json(ApiResponse.success(data, "وضعیت سفارش به‌روزرسانی شد"));
  });
}

export const equipmentControllerInstance = new EquipmentController(equipmentServiceInstance, fileHelpers);

export const equipmentImagesUpload = uploadMiddleware.multiple(
  "images",
  10,
  {
    destination: "./public/uploads/equipment",
    allowedExtensions: uploadMiddleware.getExtensionPreset("images"),
  },
  { format: "webp", quality: 82, resize: IMAGE_SIZES.LARGE },
);
