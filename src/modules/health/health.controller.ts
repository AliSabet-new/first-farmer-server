import { ApiResponse, catchAsync } from "@/core";

import { HealthService, healthServiceInstance } from "@modules/health/health.service";

export class HealthController {
  constructor(private readonly healthService: HealthService) {}

  check = catchAsync(async (req, res, next) => {
    const details = this.healthService.check();
    const statusCode = details.status === "ok" ? 200 : 503;
    const message = details.status === "ok" ? "سرویس در دسترس است" : "سرویس با مشکل مواجه است";

    res.status(statusCode).json(ApiResponse.success(details, message));
  });

  getDetail = catchAsync(async (req, res, next) => {
    const details = await this.healthService.getDetail();
    const message = details.healthCheck.status === "ok" ? "وضعیت سرویس" : "سرویس با مشکل مواجه است";

    res.status(details.statusCode).json(ApiResponse.success(details.healthCheck, message));
  });
}

export const healthControllerInstance = new HealthController(healthServiceInstance);
