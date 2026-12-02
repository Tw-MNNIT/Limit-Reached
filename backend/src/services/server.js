
import "dotenv/config";

import express from "express";
import cors from "cors";
import helmet from "helmet";
import rateLimit from "express-rate-limit";

import connectDB from "../config/database.js";

import memoryRoutes from "../routes/memoryRoutes.js";
import authRoutes from "../routes/authRoutes.js";
import aiRoutes from "../routes/aiRoutes.js";
import conversationRoutes from "../routes/conversationRoutes.js";
import memoryFolderRoutes from "../routes/memoryFolderRoutes.js";
import toolRoutes from "../routes/toolRoutes.js";
import notificationRoutes from "../routes/notificationRoutes.js";
import settingsRoutes from "../routes/settingsRoutes.js";

import authMiddleware from "../middleware/authMiddleware.js";
import { startNotificationWorker } from "./notificationService.js";

const app = express();

const requiredEnvVariables = [
  "MONGODB_URI",
  "JWT_SECRET",
  "GROQ_API_KEY",
  "FRONTEND_URL"
];

for (const variable of requiredEnvVariables) {
  if (!process.env[variable]) {
    console.error(`Missing environment variable: ${variable}`);
    process.exit(1);
  }
}

app.use(helmet());

app.use(cors({
  origin: process.env.FRONTEND_URL
}));

app.use(express.json({ limit: "1mb" }));

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 200,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many requests. Please try again later."
  }
});

app.use("/api", apiLimiter);

app.get("/api/health", (req, res) => {
  res.status(200).json({
    success: true,
    message: "JOI backend is running!"
  });
});

app.use("/api/auth", authRoutes);

app.get("/api/ai/test", (req, res) => {
  res.json({
    success: true,
    message: "AI route is working!"
  });
});

app.use("/api/ai", aiRoutes);
app.use("/api/memories", memoryRoutes);
app.use("/api/conversations", conversationRoutes);
app.use("/api/memory-folders", memoryFolderRoutes);
app.use("/api/tools", toolRoutes);
app.use("/api/notifications", notificationRoutes);
app.use("/api/settings", settingsRoutes);

app.get("/api/auth/me", authMiddleware, (req, res) => {
  res.status(200).json({
    success: true,
    user: {
      id: req.user._id,
      name: req.user.name,
      email: req.user.email
    }
  });
});

const startServer = async () => {
  try {
    await connectDB();

    const PORT = process.env.PORT || 5000;

    app.listen(PORT, () => {
      console.log(`JOI server running on port ${PORT}`);

      startNotificationWorker();
    });
  } catch (error) {
    console.error("Server startup failed:", error.message);
    process.exit(1);
  }
};

startServer();
