import { ApiResponse, catchAsync } from "@/core";

import {
  serviceApplicationServiceInstance,
  ServiceApplicationService,
} from "@modules/service-providers/service-application.service";
import type {
  AdminProvisionServiceSchemaType,
  AdminReviewServiceApplicationSchemaType,
  AdminServiceApplicationListQuerySchemaType,
  AdminServiceByPhoneQuerySchemaType,
  CreateServiceApplicationSchemaType,
  ServiceApplicationMineQuerySchemaType,
  SubmitServiceApplicationSchemaType,
  UpdateServiceApplicationSchemaType,
} from "@modules/service-providers/service-application.dto";

export class ServiceApplicationController {
  constructor(private readonly service: ServiceApplicationService) {}

  create = catchAsync<CreateServiceApplicationSchemaType>(async (req, res) => {
    const data = await this.service.create(req.userId!, req.body);
    res.status(201).json(ApiResponse.success(data, "پیش‌نویس درخواست خدمات ثبت شد"));
  });

  update = catchAsync<UpdateServiceApplicationSchemaType>(async (req, res) => {
    const data = await this.service.update(req.userId!, Number(req.params.id), req.body);
    res.json(ApiResponse.success(data, "درخواست به‌روزرسانی شد"));
  });

  submit = catchAsync<SubmitServiceApplicationSchemaType>(async (req, res) => {
    const data = await this.service.submit(req.userId!, Number(req.params.id));
    res.json(ApiResponse.success(data, "درخواست برای بررسی ارسال شد"));
  });

  listMine = catchAsync(async (req, res) => {
    const query = req.validatedQuery as ServiceApplicationMineQuerySchemaType;
    const data = await this.service.listMine(req.userId!, query);
    res.json(ApiResponse.success(data));
  });

  getMine = catchAsync(async (req, res) => {
    const data = await this.service.getMine(req.userId!, Number(req.params.id));
    res.json(ApiResponse.success(data));
  });

  deleteRejectedApplication = catchAsync(async (req, res) => {
    const data = await this.service.deleteRejectedApplication(
      req.userId!,
      Number(req.params.id),
    );
    res.json(ApiResponse.success(data, "درخواست ردشده حذف شد"));
  });

  adminList = catchAsync(async (req, res) => {
    const query = req.validatedQuery as AdminServiceApplicationListQuerySchemaType;
    const data = await this.service.adminList(query);
    res.json(ApiResponse.success(data));
  });

  adminLookupByPhone = catchAsync(async (req, res) => {
    const query = req.validatedQuery as AdminServiceByPhoneQuerySchemaType;
    const data = await this.service.adminLookupByPhone(query);
    res.json(ApiResponse.success(data));
  });

  adminGet = catchAsync(async (req, res) => {
    const data = await this.service.adminGet(Number(req.params.id));
    res.json(ApiResponse.success(data));
  });

  adminCheckShahkar = catchAsync(async (req, res) => {
    const data = await this.service.adminCheckShahkar(Number(req.params.id));
    res.json(ApiResponse.success(data, data.message));
  });

  adminUpdate = catchAsync<UpdateServiceApplicationSchemaType>(async (req, res) => {
    const data = await this.service.adminUpdate(Number(req.params.id), req.body);
    res.json(ApiResponse.success(data, "درخواست به‌روزرسانی شد"));
  });

  adminReview = catchAsync<AdminReviewServiceApplicationSchemaType>(async (req, res) => {
    const data = await this.service.adminReview(req.userId!, Number(req.params.id), req.body);
    res.json(ApiResponse.success(data, "بررسی انجام شد"));
  });

  adminProvision = catchAsync<AdminProvisionServiceSchemaType>(async (req, res) => {
    const data = await this.service.adminProvisionByPhone(req.userId!, req.body);
    res.status(201).json(ApiResponse.success(data, "خدمات‌دهنده تأیید و فعال شد"));
  });
}

export const serviceApplicationControllerInstance = new ServiceApplicationController(
  serviceApplicationServiceInstance,
);
