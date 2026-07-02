import { ApiResponse, catchAsync } from "@/core";

import { eventServiceInstance, EventService } from "@modules/event/event.service";
import type { EventListQuerySchemaType } from "@modules/event/event.dto";

export class EventController {
  constructor(private readonly service: EventService) {}

  listUpcoming = catchAsync(async (req, res) => {
    const query = req.validatedQuery as EventListQuerySchemaType;
    const result = await this.service.listUpcoming(query);
    res.json(ApiResponse.success(result, "فهرست رویدادها"));
  });

  getPublic = catchAsync(async (req, res) => {
    const data = await this.service.getPublic(Number(req.params.id));
    res.json(ApiResponse.success(data, "رویداد یافت شد"));
  });
}

export const eventControllerInstance = new EventController(eventServiceInstance);
