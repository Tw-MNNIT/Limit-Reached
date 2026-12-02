
import {
  retrieveRelevantMemories
} from "../services/memoryRetrievalService.js";

import Conversation from "../models/Conversation.js";
import Reminder from "../models/Reminder.js";
import Schedule from "../models/Schedule.js";
import User from "../models/User.js";
import mongoose from "mongoose";

import { generateAIResponse } from "../services/llmService.js";
import { extractAndSaveMemories } from "../services/memoryService.js";

const MAX_MESSAGE_LENGTH = 12000;
const MAX_CONTEXT_MESSAGES = 20;
const MAX_UPCOMING_ITEMS = 8;
const UPCOMING_CONTEXT_DAYS = 30;

const DEFAULT_TIMEZONE = "Asia/Kolkata";

const getUpcomingContext = async (userId) => {
  const now = new Date();

  const horizon = new Date(
    now.getTime() + UPCOMING_CONTEXT_DAYS * 24 * 60 * 60 * 1000
  );

  const [
    upcomingReminders,
    upcomingSchedules,
    user
  ] = await Promise.all([
    Reminder.find({
      user: userId,
      status: "pending",
      dueAt: { $gte: now, $lte: horizon }
    })
      .sort({ dueAt: 1 })
      .limit(MAX_UPCOMING_ITEMS)
      .select("title description dueAt timezone status")
      .lean(),

    Schedule.find({
      user: userId,
      status: "scheduled",
      startAt: { $gte: now, $lte: horizon }
    })
      .sort({ startAt: 1 })
      .limit(MAX_UPCOMING_ITEMS)
      .select("title description startAt endAt location timezone status")
      .lean(),

    User.findById(userId)
      .select("notificationPreferences.timezone")
      .lean()
  ]);

  return {
    upcomingReminders,
    upcomingSchedules,
    currentDateTime: now.toISOString(),
    timezone:
      user?.notificationPreferences?.timezone || DEFAULT_TIMEZONE
  };
};

export const chatWithAI = async (req, res) => {
  try {
    const { message, conversationId } = req.body;

    if (
      typeof message !== "string" ||
      !message.trim()
    ) {
      return res.status(400).json({
        success: false,
        message: "Please enter a valid message."
      });
    }

    const userMessage = message.trim();

    if (userMessage.length > MAX_MESSAGE_LENGTH) {
      return res.status(400).json({
        success: false,
        message: `Message is too long. Maximum length is ${MAX_MESSAGE_LENGTH} characters.`
      });
    }

    const userId = req.user._id;

    let conversation;

    if (conversationId) {
      if (!mongoose.Types.ObjectId.isValid(conversationId)) {
        return res.status(400).json({
          success: false,
          message: "Invalid conversation ID."
        });
      }

      conversation = await Conversation.findOne({
        _id: conversationId,
        user: userId
      });

      if (!conversation) {
        return res.status(404).json({
          success: false,
          message: "Conversation not found."
        });
      }
    } else {
      conversation = await Conversation.create({
        user: userId,
        title: userMessage.substring(0, 40),
        messages: []
      });
    }

    conversation.messages.push({
      role: "user",
      content: userMessage
    });

    await conversation.save();

    const conversationHistory = conversation.messages
      .slice(-MAX_CONTEXT_MESSAGES)
      .map((msg) => ({
        role: msg.role,
        content: msg.content
      }));

    console.log(
      `JOI: Processing ${conversationHistory.length} recent messages.`
    );

    const relevantMemories = await retrieveRelevantMemories(
      userMessage,
      userId
    );

    console.log(
      `JOI: Retrieved ${relevantMemories.length} relevant memories.`
    );

    let upcomingContext = {
      upcomingReminders: [],
      upcomingSchedules: [],
      currentDateTime: new Date().toISOString(),
      timezone: DEFAULT_TIMEZONE
    };

    try {
      upcomingContext = await getUpcomingContext(userId);

      console.log(
        `JOI: Upcoming context loaded - ${upcomingContext.upcomingReminders.length} reminders, ${upcomingContext.upcomingSchedules.length} schedules.`
      );

      console.log(
        `JOI: Using timezone ${upcomingContext.timezone}.`
      );
    } catch (contextError) {
      console.error(
        "JOI UPCOMING CONTEXT ERROR:",
        contextError.message
      );
    }

    const agentResult = await generateAIResponse(
      conversationHistory,
      relevantMemories,
      {
        userId: String(userId),
        conversationId: String(conversation._id),
        ...upcomingContext
      }
    );

    if (
      !agentResult ||
      typeof agentResult.reply !== "string" ||
      !agentResult.reply.trim()
    ) {
      throw new Error("The AI service returned an empty response.");
    }

    const finalReply = agentResult.reply.trim();

    conversation.messages.push({
      role: "assistant",
      content: finalReply
    });

    await conversation.save();

    console.log("JOI: Conversation saved successfully.");

    void extractAndSaveMemories(conversation, userId).catch((error) => {
      console.error(
        "JOI MEMORY EXTRACTION ERROR:",
        error.message
      );
    });

    return res.status(200).json({
      success: true,
      reply: finalReply,
      conversationId: conversation._id,
      pendingActions: agentResult.pendingActions || []
    });

  } catch (error) {
    console.error("JOI AI ERROR:", error);

    return res.status(500).json({
      success: false,
      message: "JOI could not generate a response. Please try again."
    });
  }
};
