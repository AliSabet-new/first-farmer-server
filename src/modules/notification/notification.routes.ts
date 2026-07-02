import { Router } from "express";

import { authMiddlewareInstance, validate } from "@/core";

import { notificationControllerInstance } from "@modules/notification/notification.controller";
import { NotificationListQuery, NotificationParamSchema } from "@modules/notification/notification.dto";

const router = Router();

router.use(authMiddlewareInstance.authenticate);

router.get("/", validate({ query: NotificationListQuery }), notificationControllerInstance.list);
router.get("/unread-count", notificationControllerInstance.unreadCount);
router.get("/:id", validate({ params: NotificationParamSchema }), notificationControllerInstance.getOne);
router.patch("/:id/read", validate({ params: NotificationParamSchema }), notificationControllerInstance.markAsRead);
router.patch("/read-all", notificationControllerInstance.markAllAsRead);

export { router as notificationRoutes };
