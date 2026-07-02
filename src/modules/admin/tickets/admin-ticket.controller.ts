import { ApiResponse, catchAsync } from "@/core";

import { AdminUtils } from "@modules/admin/admin.utils";
import { AdminTicketService, adminTicketService } from "@modules/admin/tickets/admin-ticket.service";
import type {
  AdminAddTicketMessageBodyType,
  AdminTicketListQueryType,
  AdminTicketUpdateBodyType,
} from "@modules/admin/tickets/admin-ticket.dto";

export class AdminTicketController {
  constructor(private readonly service: AdminTicketService) {}

  find = catchAsync(async (req, res) => {
    const query = req.validatedQuery as AdminTicketListQueryType;
    const result = await this.service.find(query);
    res.json(ApiResponse.success(result));
  });

  findOne = catchAsync(async (req, res) => {
    const data = await this.service.findOne(AdminUtils.parseId(req));
    res.json(ApiResponse.success(data));
  });

  update = catchAsync<AdminTicketUpdateBodyType>(async (req, res) => {
    const ticket = await this.service.update(AdminUtils.parseId(req), req.body);
    res.json(ApiResponse.success(ticket, "تیکت به‌روزرسانی شد"));
  });

  addMessage = catchAsync<AdminAddTicketMessageBodyType>(async (req, res) => {
    const ticket = await this.service.addMessage(AdminUtils.parseId(req), req.userId!, req.body);
    res.json(ApiResponse.success(ticket, "پاسخ ارسال شد"));
  });

  remove = catchAsync(async (req, res) => {
    const data = await this.service.remove(AdminUtils.parseId(req));
    res.json(ApiResponse.success(data, "تیکت حذف شد"));
  });
}

export const adminTicketController = new AdminTicketController(adminTicketService);
