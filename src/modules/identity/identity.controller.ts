import { ApiResponse, catchAsync, dbServiceInstance } from "@/core";

import { IdentityService } from "@modules/identity/identity.service";
import type { ShahkarCheckBodySchemaType } from "@modules/identity/identity.dto";

export class IdentityController {
  constructor(private readonly service: IdentityService) {}

  checkShahkar = catchAsync<ShahkarCheckBodySchemaType>(async (req, res) => {
    const data = await this.service.checkShahkarForUser(req.userId!, req.body);
    res.json(ApiResponse.success(data, data.message));
  });
}

export const identityServiceInstance = new IdentityService(dbServiceInstance);
export const identityController = new IdentityController(identityServiceInstance);
