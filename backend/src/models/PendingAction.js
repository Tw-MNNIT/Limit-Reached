
import mongoose from "mongoose";

const pendingActionSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true
    },
    conversation: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Conversation",
      required: true
    },
    toolName: {
      type: String,
      required: true,
      enum: [
        "update_note",
        "delete_note",
        "complete_reminder",
        "delete_reminder",
        "update_schedule",
        "cancel_schedule"
      ]
    },
    arguments: {
      type: mongoose.Schema.Types.Mixed,
      required: true
    },
    status: {
      type: String,
      enum: [
        "pending",
        "executing",
        "confirmed",
        "rejected",
        "expired"
      ],
      default: "pending"
    },
    expiresAt: {
      type: Date,
      required: true
    },
    executedAt: {
      type: Date,
      default: null
    }
  },
  { timestamps: true }
);

pendingActionSchema.index({ user: 1, status: 1, createdAt: -1 });

export default mongoose.model("PendingAction", pendingActionSchema);
