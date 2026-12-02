
import express from "express";
import authMiddleware from "../middleware/authMiddleware.js";

import {
  getNotifications,
  markNotificationRead,
  markAllNotificationsRead,
  dismissNotification
} from "../controllers/notificationController.js";

const router = express.Router();

router.use(authMiddleware);

router.get("/", getNotifications);

router.patch("/read-all", markAllNotificationsRead);

router.patch("/:notificationId/read", markNotificationRead);

router.patch("/:notificationId/dismiss", dismissNotification);

export default router;

