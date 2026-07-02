import { ApiResponse, catchAsync } from "@/core";

import { landingServiceInstance, LandingService } from "@modules/landing/landing.service";
import type { LandingQuerySchemaType } from "@modules/landing/landing.dto";

export class LandingController {
  constructor(private readonly service: LandingService) {}

  getHome = catchAsync(async (req, res) => {
    const query = req.validatedQuery as LandingQuerySchemaType;
    const data = await this.service.getHome(query);
    res.json(ApiResponse.success(data));
  });

  getCounts = catchAsync(async (_req, res) => {
    const data = await this.service.getCounts();
    res.json(ApiResponse.success(data));
  });

  getBanners = catchAsync(async (_req, res) => {
    const data = await this.service.getBanners();
    res.json(ApiResponse.success({ items: data }));
  });
}

export const landingControllerInstance = new LandingController(landingServiceInstance);
