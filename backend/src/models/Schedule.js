
import mongoose from "mongoose";

const scheduleSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200
    },
    description: {
      type: String,
      default: "",
      trim: true,
      maxlength: 2000
    },
    startAt: {
      type: Date,
      required: true
    },
    endAt: {
      type: Date,
      default: null
    },
    location: {
      type: String,
      default: "",
      trim: true,
      maxlength: 300
    },
    status: {
      type: String,
      enum: ["scheduled", "completed", "cancelled"],
      default: "scheduled"
    },
    timezone: {
      type: String,
      default: "Asia/Kolkata"
    }
  },
  { timestamps: true }
);

scheduleSchema.index({ user: 1, startAt: 1, status: 1 });

export default mongoose.model("Schedule", scheduleSchema);
