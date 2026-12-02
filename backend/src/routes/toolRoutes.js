
import express from "express";
import authMiddleware from "../middleware/authMiddleware.js";

import {
  getToolsOverview,
  confirmToolAction,
  rejectToolAction
} from "../controllers/toolController.js";

const router = express.Router();

router.use(authMiddleware);

// Dashboard data
router.get("/overview", getToolsOverview);

// Consequential actions require confirmation
router.post("/:actionId/confirm", confirmToolAction);
router.post("/:actionId/reject", rejectToolAction);

export default router;
