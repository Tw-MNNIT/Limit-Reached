
import mongoose from "mongoose";

const notificationSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true
    },

    type: {
      type: String,
      enum: [
        "reminder_due",
        "schedule_upcoming",
        "proactive_suggestion",
        "system"
      ],
      required: true
    },

    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200
    },

    message: {
      type: String,
      required: true,
      trim: true,
      maxlength: 1000
    },

    relatedModel: {
      type: String,
      enum: ["Reminder", "Schedule", "Memory", null],
      default: null
    },

    relatedId: {
      type: mongoose.Schema.Types.ObjectId,
      default: null
    },

    dedupeKey: {
      type: String,
      required: true,
      trim: true,
      maxlength: 300
    },

    scheduledFor: {
      type: Date,
      default: null
    },

    status: {
      type: String,
      enum: ["unread", "read", "dismissed"],
      default: "unread",
      index: true
    },

    readAt: {
      type: Date,
      default: null
    },

    dismissedAt: {
      type: Date,
      default: null
    }
  },
  {
    timestamps: true
  }
);

// Prevent duplicate notifications for the same user and event.
notificationSchema.index(
  { user: 1, dedupeKey: 1 },
  { unique: true }
);

// Efficiently retrieve a user's notification inbox.
notificationSchema.index({
  user: 1,
  status: 1,
  createdAt: -1
});

const Notification = mongoose.model(
  "Notification",
  notificationSchema
);

export default Notification;
