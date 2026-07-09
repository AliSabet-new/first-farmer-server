import { ApiResponse, catchAsync } from "@/core";

import { ticketServiceInstance, TicketService } from "@modules/ticket/ticket.service";
import type {
  AddTicketMessageSchemaType,
  CreateTicketSchemaType,
  TicketMineQuerySchemaType,
} from "@modules/ticket/ticket.dto";

export class TicketController {
  constructor(private readonly service: TicketService) {}

  listMine = catchAsync(async (req, res) => {
    const query = req.validatedQuery as TicketMineQuerySchemaType;
    const result = await this.service.listMine(req.userId!, query);
    res.json(ApiResponse.success(result));
  });

  getMine = catchAsync(async (req, res) => {
    const data = await this.service.getMine(req.userId!, Number(req.params.id));
    res.json(ApiResponse.success(data));
  });

  create = catchAsync<CreateTicketSchemaType>(async (req, res) => {
    const data = await this.service.create(req.userId!, req.body);
    res.status(201).json(ApiResponse.success(data, "تیکت ایجاد شد"));
  });

  addMessage = catchAsync<AddTicketMessageSchemaType>(async (req, res) => {
    const data = await this.service.addMessage(req.userId!, Number(req.params.id), req.body);
    res.json(ApiResponse.success(data, "پیام ارسال شد"));
  });

  close = catchAsync(async (req, res) => {
    const data = await this.service.close(req.userId!, Number(req.params.id));
    res.json(ApiResponse.success(data, "تیکت بسته شد"));
  });
}

export const ticketControllerInstance = new TicketController(ticketServiceInstance);
