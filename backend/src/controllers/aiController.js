
import {
  retrieveRelevantMemories
} from "../services/memoryRetrievalService.js";

import Conversation from "../models/Conversation.js";
import mongoose from "mongoose";

import { generateAIResponse } from "../services/llmService.js";
import { extractAndSaveMemories } from "../services/memoryService.js";

const MAX_MESSAGE_LENGTH = 12000;
const MAX_CONTEXT_MESSAGES = 20;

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

    // Save the user's message.
    conversation.messages.push({
      role: "user",
      content: userMessage
    });

    await conversation.save();

    // Prepare recent conversation context.
    const conversationHistory = conversation.messages
      .slice(-MAX_CONTEXT_MESSAGES)
      .map((msg) => ({
        role: msg.role,
        content: msg.content
      }));

    console.log(
      `JOI: Processing ${conversationHistory.length} recent messages.`
    );

    // Retrieve relevant memories for this authenticated user.
    const relevantMemories = await retrieveRelevantMemories(
      userMessage,
      userId
    );

    console.log(
      `JOI: Retrieved ${relevantMemories.length} relevant memories.`
    );

    // Generate response and execute any requested tools.
    const agentResult = await generateAIResponse(
      conversationHistory,
      relevantMemories,
      {
        userId: String(userId),
        conversationId: String(conversation._id)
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

    // Save JOI's final response.
    conversation.messages.push({
      role: "assistant",
      content: finalReply
    });

    await conversation.save();

    console.log("JOI: Conversation saved successfully.");

    // Extract memories in the background.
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
