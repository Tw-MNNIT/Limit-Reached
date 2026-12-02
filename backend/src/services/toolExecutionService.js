
import mongoose from "mongoose";

import Note from "../models/Note.js";
import Reminder from "../models/Reminder.js";
import Schedule from "../models/Schedule.js";
import PendingAction from "../models/PendingAction.js";

const MAX_LIMIT = 50;

function validateText(value, field, maxLength = 200) {
  if (
    typeof value !== "string" ||
    !value.trim() ||
    value.trim().length > maxLength
  ) {
    throw new Error(`${field} must be a non-empty string of at most ${maxLength} characters.`);
  }

  return value.trim();
}

function validateOptionalText(value, field, maxLength = 2000) {
  if (value === undefined) return undefined;

  if (typeof value !== "string" || value.length > maxLength) {
    throw new Error(`${field} must be a string of at most ${maxLength} characters.`);
  }

  return value.trim();
}

function validateId(id, field) {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new Error(`Invalid ${field}.`);
  }

  return id;
}

function validateDate(value, field) {
  const date = new Date(value);

  if (!value || Number.isNaN(date.getTime())) {
    throw new Error(`${field} must be a valid date and time.`);
  }

  return date;
}

function validateLimit(value) {
  if (value === undefined) return 20;

  if (!Number.isInteger(value) || value < 1 || value > MAX_LIMIT) {
    throw new Error(`Limit must be between 1 and ${MAX_LIMIT}.`);
  }

  return value;
}

function validateTags(tags) {
  if (tags === undefined) return [];

  if (
    !Array.isArray(tags) ||
    tags.length > 20 ||
    tags.some((tag) => typeof tag !== "string" || tag.trim().length > 40)
  ) {
    throw new Error("Tags must be an array of at most 20 strings, each up to 40 characters.");
  }

  return [...new Set(tags.map((tag) => tag.trim()).filter(Boolean))];
}

async function requestConfirmation({
  userId,
  conversationId,
  toolName,
  arguments: actionArguments
}) {
  const pendingAction = await PendingAction.create({
    user: userId,
    conversation: conversationId,
    toolName,
    arguments: actionArguments,
    expiresAt: new Date(Date.now() + 10 * 60 * 1000)
  });

  return {
    success: true,
    confirmationRequired: true,
    pendingActionId: pendingAction._id,
    message: "This action requires your confirmation before it can be performed."
  };
}

export async function executeTool(
  toolName,
  args,
  userId,
  conversationId
) {
  if (!userId || !mongoose.Types.ObjectId.isValid(userId)) {
    throw new Error("Authenticated user is required.");
  }

  if (!conversationId || !mongoose.Types.ObjectId.isValid(conversationId)) {
    throw new Error("A valid conversation is required.");
  }

  if (!args || typeof args !== "object" || Array.isArray(args)) {
    throw new Error("Invalid tool arguments.");
  }

  switch (toolName) {
    // NOTES

    case "create_note": {
      const title = validateText(args.title, "Title");
      const content = validateText(args.content, "Content", 20000);
      const tags = validateTags(args.tags);

      const note = await Note.create({
        user: userId,
        title,
        content,
        tags
      });

      return {
        success: true,
        message: "Note created successfully.",
        note: {
          id: note._id,
          title: note.title,
          content: note.content,
          tags: note.tags,
          createdAt: note.createdAt
        }
      };
    }

    case "list_notes": {
      const limit = validateLimit(args.limit);

      const notes = await Note.find({
        user: userId,
        isArchived: false
      })
        .sort({ updatedAt: -1 })
        .limit(limit)
        .select("title content tags createdAt updatedAt");

      return {
        success: true,
        count: notes.length,
        notes
      };
    }

    case "search_notes": {
      const query = validateText(args.query, "Search query", 100);

      const escapedQuery = query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

      const notes = await Note.find({
        user: userId,
        isArchived: false,
        $or: [
          { title: { $regex: escapedQuery, $options: "i" } },
          { content: { $regex: escapedQuery, $options: "i" } },
          { tags: { $regex: escapedQuery, $options: "i" } }
        ]
      })
        .sort({ updatedAt: -1 })
        .limit(20)
        .select("title content tags createdAt updatedAt");

      return {
        success: true,
        count: notes.length,
        notes
      };
    }

    case "update_note": {
      const noteId = validateId(args.noteId, "note ID");

      const existing = await Note.findOne({
        _id: noteId,
        user: userId,
        isArchived: false
      });

      if (!existing) {
        throw new Error("Note not found.");
      }

      const updates = {};

      if (args.title !== undefined) {
        updates.title = validateText(args.title, "Title");
      }

      if (args.content !== undefined) {
        updates.content = validateText(args.content, "Content", 20000);
      }

      if (args.tags !== undefined) {
        updates.tags = validateTags(args.tags);
      }

      if (Object.keys(updates).length === 0) {
        throw new Error("Provide at least one field to update.");
      }

      return requestConfirmation({
        userId,
        conversationId,
        toolName,
        arguments: { noteId, updates }
      });
    }

    case "delete_note": {
      const noteId = validateId(args.noteId, "note ID");

      const note = await Note.findOne({
        _id: noteId,
        user: userId,
        isArchived: false
      }).select("title");

      if (!note) {
        throw new Error("Note not found.");
      }

      return requestConfirmation({
        userId,
        conversationId,
        toolName,
        arguments: { noteId }
      });
    }

    // REMINDERS

    case "create_reminder": {
      const title = validateText(args.title, "Title");
      const dueAt = validateDate(args.dueAt, "Due date");

      if (dueAt <= new Date()) {
        throw new Error("Reminder date and time must be in the future.");
      }

      const description = validateOptionalText(
        args.description,
        "Description"
      );

      const reminder = await Reminder.create({
        user: userId,
        title,
        description: description || "",
        dueAt,
        timezone: args.timezone || "Asia/Kolkata"
      });

      return {
        success: true,
        message: "Reminder saved successfully.",
        reminder: {
          id: reminder._id,
          title: reminder.title,
          description: reminder.description,
          dueAt: reminder.dueAt,
          status: reminder.status,
          timezone: reminder.timezone
        },
        notificationStatus: "JOI checks saved reminders through its notification worker and may create an in-app notification within 24 hours of the due time, subject to your notification preferences and daily limit. Phone push notifications are not configured."
      };
    }

    case "list_reminders": {
      const limit = validateLimit(args.limit);
      const status = args.status || "pending";

      if (!["pending", "completed", "cancelled", "all"].includes(status)) {
        throw new Error("Invalid reminder status.");
      }

      const filter = { user: userId };

      if (status !== "all") {
        filter.status = status;
      }

      const reminders = await Reminder.find(filter)
        .sort({ dueAt: 1 })
        .limit(limit)
        .select("title description dueAt status timezone createdAt");

      return {
        success: true,
        count: reminders.length,
        reminders
      };
    }

    case "complete_reminder": {
      const reminderId = validateId(args.reminderId, "reminder ID");

      const reminder = await Reminder.findOne({
        _id: reminderId,
        user: userId,
        status: "pending"
      });

      if (!reminder) {
        throw new Error("Pending reminder not found.");
      }

      return requestConfirmation({
        userId,
        conversationId,
        toolName,
        arguments: { reminderId }
      });
    }

    case "delete_reminder": {
      const reminderId = validateId(args.reminderId, "reminder ID");

      const reminder = await Reminder.findOne({
        _id: reminderId,
        user: userId,
        status: { $ne: "cancelled" }
      });

      if (!reminder) {
        throw new Error("Reminder not found.");
      }

      return requestConfirmation({
        userId,
        conversationId,
        toolName,
        arguments: { reminderId }
      });
    }

    // SCHEDULING

    case "create_schedule": {
      const title = validateText(args.title, "Title");
      const startAt = validateDate(args.startAt, "Start date");

      if (startAt <= new Date()) {
        throw new Error("Schedule start time must be in the future.");
      }

      const endAt =
        args.endAt === undefined
          ? null
          : validateDate(args.endAt, "End date");

      if (endAt && endAt <= startAt) {
        throw new Error("End time must be after start time.");
      }

      const description = validateOptionalText(
        args.description,
        "Description"
      );

      const location = validateOptionalText(
        args.location,
        "Location",
        300
      );

      const schedule = await Schedule.create({
        user: userId,
        title,
        description: description || "",
        startAt,
        endAt,
        location: location || "",
        timezone: args.timezone || "Asia/Kolkata"
      });

      return {
        success: true,
        message: "Schedule entry saved successfully.",
        schedule: {
          id: schedule._id,
          title: schedule.title,
          startAt: schedule.startAt,
          endAt: schedule.endAt,
          location: schedule.location,
          status: schedule.status,
          timezone: schedule.timezone
        },
        calendarStatus: "Saved in JOI only. External calendar synchronization is not configured."
      };
    }

    case "list_schedules": {
      const limit = validateLimit(args.limit);
      const status = args.status || "scheduled";

      if (!["scheduled", "completed", "cancelled", "all"].includes(status)) {
        throw new Error("Invalid schedule status.");
      }

      const filter = { user: userId };

      if (status !== "all") {
        filter.status = status;
      }

      const schedules = await Schedule.find(filter)
        .sort({ startAt: 1 })
        .limit(limit)
        .select("title description startAt endAt location status timezone");

      return {
        success: true,
        count: schedules.length,
        schedules
      };
    }

    case "update_schedule": {
      const scheduleId = validateId(args.scheduleId, "schedule ID");

      const existing = await Schedule.findOne({
        _id: scheduleId,
        user: userId,
        status: "scheduled"
      });

      if (!existing) {
        throw new Error("Scheduled event not found.");
      }

      const updates = {};

      if (args.title !== undefined) {
        updates.title = validateText(args.title, "Title");
      }

      if (args.description !== undefined) {
        updates.description = validateOptionalText(
          args.description,
          "Description"
        );
      }

      if (args.location !== undefined) {
        updates.location = validateOptionalText(
          args.location,
          "Location",
          300
        );
      }

      if (args.startAt !== undefined) {
        updates.startAt = validateDate(args.startAt, "Start date");
      }

      if (args.endAt !== undefined) {
        updates.endAt = validateDate(args.endAt, "End date");
      }

      const nextStart = updates.startAt || existing.startAt;
      const nextEnd =
        updates.endAt === undefined ? existing.endAt : updates.endAt;

      if (nextEnd && nextEnd <= nextStart) {
        throw new Error("End time must be after start time.");
      }

      if (Object.keys(updates).length === 0) {
        throw new Error("Provide at least one field to update.");
      }

      return requestConfirmation({
        userId,
        conversationId,
        toolName,
        arguments: { scheduleId, updates }
      });
    }

    case "cancel_schedule": {
      const scheduleId = validateId(args.scheduleId, "schedule ID");

      const schedule = await Schedule.findOne({
        _id: scheduleId,
        user: userId,
        status: "scheduled"
      });

      if (!schedule) {
        throw new Error("Scheduled event not found.");
      }

      return requestConfirmation({
        userId,
        conversationId,
        toolName,
        arguments: { scheduleId }
      });
    }

    default:
      throw new Error(`Tool "${toolName}" is not available.`);
  }
}
