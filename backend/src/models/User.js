
import mongoose from "mongoose";

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true
    },

    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true
    },

    password: {
      type: String,
      required: true,
      select: false
    },

    notificationPreferences: {
      proactiveAssistance: {
        type: Boolean,
        default: true
      },

      reminderNotifications: {
        type: Boolean,
        default: true
      },

      scheduleNotifications: {
        type: Boolean,
        default: true
      },

      proactiveCheckIns: {
        type: Boolean,
        default: false
      },

      timezone: {
        type: String,
        default: "Asia/Kolkata"
      },

      dailyNotificationLimit: {
        type: Number,
        default: 5,
        min: 1,
        max: 20
      }
    }
  },
  {
    timestamps: true
  }
);

const User = mongoose.model("User", userSchema);

export default User;
