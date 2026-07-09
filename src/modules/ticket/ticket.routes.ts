import { Router } from "express";

import { authMiddlewareInstance, validate } from "@/core";

import { ticketControllerInstance } from "@modules/ticket/ticket.controller";
import {
  AddTicketMessageSchema,
  CreateTicketSchema,
  TicketIdParamSchema,
  TicketMineQuerySchema,
} from "@modules/ticket/ticket.dto";

const router = Router();

router.use(authMiddlewareInstance.authenticate);

router.get("/mine", validate({ query: TicketMineQuerySchema }), ticketControllerInstance.listMine);
router.get("/mine/:id", validate({ params: TicketIdParamSchema }), ticketControllerInstance.getMine);
router.post("/", validate({ body: CreateTicketSchema }), ticketControllerInstance.create);
router.post(
  "/:id/messages",
  validate({ params: TicketIdParamSchema, body: AddTicketMessageSchema }),
  ticketControllerInstance.addMessage,
);
router.patch("/:id/close", validate({ params: TicketIdParamSchema }), ticketControllerInstance.close);

export { router as ticketRoutes };
