import { Router } from "express";

import { validate } from "@/core";

import { eventControllerInstance } from "@modules/event/event.controller";
import { EventIdParamSchema, EventListQuerySchema } from "@modules/event/event.dto";

const router = Router();

router.get("/", validate({ query: EventListQuerySchema }), eventControllerInstance.listUpcoming);
router.get("/:id", validate({ params: EventIdParamSchema }), eventControllerInstance.getPublic);

export { router as eventRoutes };
