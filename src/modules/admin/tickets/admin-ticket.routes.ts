import { Router } from "express";

import { validate } from "@/core";

import { AdminIntIdParamSchema } from "@modules/admin/shared.dto";
import { adminTicketController } from "@modules/admin/tickets/admin-ticket.controller";
import {
  AdminAddTicketMessageBody,
  AdminTicketListQuery,
  AdminTicketUpdateBody,
} from "@modules/admin/tickets/admin-ticket.dto";

const router = Router();

router.get("/", validate({ query: AdminTicketListQuery }), adminTicketController.find);
router.get("/:id", validate({ params: AdminIntIdParamSchema }), adminTicketController.findOne);
router.patch(
  "/:id",
  validate({ params: AdminIntIdParamSchema, body: AdminTicketUpdateBody }),
  adminTicketController.update,
);
router.post(
  "/:id/messages",
  validate({ params: AdminIntIdParamSchema, body: AdminAddTicketMessageBody }),
  adminTicketController.addMessage,
);
router.delete("/:id", validate({ params: AdminIntIdParamSchema }), adminTicketController.remove);

export { router as adminTicketRoutes };
