
import mongoose from "mongoose";
import PendingAction from "../models/PendingAction.js";
import Note from "../models/Note.js";
import Reminder from "../models/Reminder.js";
import Schedule from "../models/Schedule.js";

async function performConfirmedAction(action) {
  const { toolName, arguments: args, user } = action;

  switch (toolName) {
    case "update_note": {
      const note = await Note.findOneAndUpdate(
        { _id: args.noteId, user },
        { $set: args.updates },
        { new: true, runValidators: true }
      );

      if (!note) throw new Error("The note could not be found.");

      return {
        success: true,
        message: `Note "${note.title}" was updated successfully.`
      };
    }

    case "delete_note": {
      const note = await Note.findOneAndDelete({
        _id: args.noteId,
        user
      });

      if (!note) throw new Error("The note could not be found.");

      return {
        success: true,
        message: `Note "${note.title}" was deleted successfully.`
      };
    }

    case "complete_reminder": {
      const reminder = await Reminder.findOneAndUpdate(
        { _id: args.reminderId, user, status: "pending" },
        {
          $set: {
            status: "completed",
            completedAt: new Date()
          }
        },
        { new: true, runValidators: true }
      );

      if (!reminder) {
        throw new Error("The pending reminder could not be found.");
      }

      return {
        success: true,
        message: `Reminder "${reminder.title}" was marked as completed.`
      };
    }

    case "delete_reminder": {
      const reminder = await Reminder.findOneAndDelete({
        _id: args.reminderId,
        user
      });

      if (!reminder) throw new Error("The reminder could not be found.");

      return {
        success: true,
        message: `Reminder "${reminder.title}" was deleted.`
      };
    }

    case "update_schedule": {
      const existingSchedule = await Schedule.findOne({
        _id: args.scheduleId,
        user,
        status: "scheduled"
      });

      if (!existingSchedule) {
        throw new Error("The scheduled event could not be found.");
      }

      const updates = args.updates || {};

      const nextStart = Object.prototype.hasOwnProperty.call(
        updates,
        "startAt"
      )
        ? new Date(updates.startAt)
        : existingSchedule.startAt;

      const nextEnd = Object.prototype.hasOwnProperty.call(
        updates,
        "endAt"
      )
        ? updates.endAt === null || updates.endAt === ""
          ? null
          : new Date(updates.endAt)
        : existingSchedule.endAt;

      if (Number.isNaN(new Date(nextStart).getTime())) {
        throw new Error("The new schedule start time is invalid.");
      }

      if (
        nextEnd !== null &&
        Number.isNaN(new Date(nextEnd).getTime())
      ) {
        throw new Error("The new schedule end time is invalid.");
      }

      if (nextEnd !== null && new Date(nextEnd) <= new Date(nextStart)) {
        throw new Error("The end time must be later than the start time.");
      }

      const schedule = await Schedule.findOneAndUpdate(
        {
          _id: args.scheduleId,
          user,
          status: "scheduled"
        },
        { $set: updates },
        { new: true, runValidators: true }
      );

      if (!schedule) {
        throw new Error("The scheduled event could not be updated.");
      }

      return {
        success: true,
        message: `Schedule "${schedule.title}" was updated successfully.`
      };
    }

    case "cancel_schedule": {
      const schedule = await Schedule.findOneAndUpdate(
        { _id: args.scheduleId, user, status: "scheduled" },
        { $set: { status: "cancelled" } },
        { new: true, runValidators: true }
      );

      if (!schedule) {
        throw new Error("The scheduled event could not be found.");
      }

      return {
        success: true,
        message: `Schedule "${schedule.title}" was cancelled.`
      };
    }

    default:
      throw new Error("This action is not supported.");
  }
}

// Fetch the authenticated user's real tool data for the Tools dashboard.
export async function getToolsOverview(req, res) {
  try {
    const userId = req.user._id;

    const [notes, reminders, schedules, noteCount, reminderCount, scheduleCount] =
      await Promise.all([
        Note.find({ user: userId, isArchived: false })
          .sort({ updatedAt: -1 })
          .limit(50)
          .select("title content tags createdAt updatedAt")
          .lean(),

        Reminder.find({ user: userId })
          .sort({ dueAt: 1 })
          .limit(50)
          .select("title description dueAt status timezone completedAt")
          .lean(),

        Schedule.find({ user: userId })
          .sort({ startAt: 1 })
          .limit(50)
          .select("title description startAt endAt location status timezone")
          .lean(),

        Note.countDocuments({ user: userId, isArchived: false }),
        Reminder.countDocuments({ user: userId, status: "pending" }),
        Schedule.countDocuments({ user: userId, status: "scheduled" })
      ]);

    return res.status(200).json({
      success: true,
      data: {
        notes,
        reminders,
        schedules,
        counts: {
          notes: noteCount,
          pendingReminders: reminderCount,
          upcomingSchedules: scheduleCount
        }
      }
    });
  } catch (error) {
    console.error("Get tools overview error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to load your tools data."
    });
  }
}

export async function confirmToolAction(req, res) {
  try {
    const { actionId } = req.params;
    const userId = req.user._id;

    if (!mongoose.Types.ObjectId.isValid(actionId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid action ID."
      });
    }

    const action = await PendingAction.findOneAndUpdate(
      {
        _id: actionId,
        user: userId,
        status: "pending",
        expiresAt: { $gt: new Date() }
      },
      { $set: { status: "executing" } },
      { new: true }
    );

    if (!action) {
      return res.status(404).json({
        success: false,
        message:
          "This action is unavailable, has expired, or has already been handled."
      });
    }

    try {
      const result = await performConfirmedAction(action);

      action.status = "confirmed";
      action.executedAt = new Date();
      await action.save();

      return res.status(200).json({
        success: true,
        message: result.message,
        result
      });
    } catch (error) {
      action.status = "pending";
      await action.save();
      throw error;
    }
  } catch (error) {
    console.error("Confirm tool action error:", error);

    return res.status(400).json({
      success: false,
      message: error.message || "Unable to execute this action."
    });
  }
}

export async function rejectToolAction(req, res) {
  try {
    const { actionId } = req.params;
    const userId = req.user._id;

    if (!mongoose.Types.ObjectId.isValid(actionId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid action ID."
      });
    }

    const action = await PendingAction.findOneAndUpdate(
      {
        _id: actionId,
        user: userId,
        status: "pending",
        expiresAt: { $gt: new Date() }
      },
      { $set: { status: "rejected" } },
      { new: true }
    );

    if (!action) {
      return res.status(404).json({
        success: false,
        message:
          "This action is unavailable, has expired, or has already been handled."
      });
    }

    return res.status(200).json({
      success: true,
      message: "Action rejected. No changes were made."
    });
  } catch (error) {
    console.error("Reject tool action error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to reject this action."
    });
  }
}
