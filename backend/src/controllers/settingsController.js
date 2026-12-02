
import User from "../models/User.js";

const defaultAssistantPreferences = {
  voiceResponses: true,
  speechRate: 1,
  language: "English",
  theme: "dark"
};

const getSettings = async (req, res) => {
  try {
    const user = await User.findById(req.user._id)
      .select("name email notificationPreferences assistantPreferences")
      .lean();

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found."
      });
    }

    return res.status(200).json({
      success: true,
      settings: {
        name: user.name,
        email: user.email,

        notificationPreferences: {
          proactiveAssistance:
            user.notificationPreferences?.proactiveAssistance ?? true,

          reminderNotifications:
            user.notificationPreferences?.reminderNotifications ?? true,

          scheduleNotifications:
            user.notificationPreferences?.scheduleNotifications ?? true,

          proactiveCheckIns:
            user.notificationPreferences?.proactiveCheckIns ?? false,

          timezone:
            user.notificationPreferences?.timezone || "Asia/Kolkata",

          dailyNotificationLimit:
            user.notificationPreferences?.dailyNotificationLimit ?? 5
        },

        assistantPreferences: {
          ...defaultAssistantPreferences,
          ...(user.assistantPreferences || {})
        }
      }
    });

  } catch (error) {
    console.error("Get settings error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to retrieve settings."
    });
  }
};

const updateSettings = async (req, res) => {
  try {
    const {
      proactiveAssistance,
      reminderNotifications,
      scheduleNotifications,
      proactiveCheckIns,
      timezone,
      dailyNotificationLimit,
      voiceResponses,
      speechRate,
      language,
      theme
    } = req.body;

    const updates = {};

    const booleanFields = {
      proactiveAssistance,
      reminderNotifications,
      scheduleNotifications,
      proactiveCheckIns,
      voiceResponses
    };

    for (const [field, value] of Object.entries(booleanFields)) {
      if (value !== undefined) {
        if (typeof value !== "boolean") {
          return res.status(400).json({
            success: false,
            message: `${field} must be a boolean.`
          });
        }

        const path =
          field === "voiceResponses"
            ? `assistantPreferences.${field}`
            : `notificationPreferences.${field}`;

        updates[path] = value;
      }
    }

    if (timezone !== undefined) {
      if (
        typeof timezone !== "string" ||
        timezone.trim().length === 0
      ) {
        return res.status(400).json({
          success: false,
          message: "Please provide a valid timezone."
        });
      }

      try {
        Intl.DateTimeFormat("en-US", {
          timeZone: timezone
        });
      } catch {
        return res.status(400).json({
          success: false,
          message: "Invalid timezone."
        });
      }

      updates["notificationPreferences.timezone"] =
        timezone.trim();
    }

    if (dailyNotificationLimit !== undefined) {
      if (
        !Number.isInteger(dailyNotificationLimit) ||
        dailyNotificationLimit < 1 ||
        dailyNotificationLimit > 20
      ) {
        return res.status(400).json({
          success: false,
          message: "Daily notification limit must be between 1 and 20."
        });
      }

      updates["notificationPreferences.dailyNotificationLimit"] =
        dailyNotificationLimit;
    }

    if (speechRate !== undefined) {
      if (
        typeof speechRate !== "number" ||
        !Number.isFinite(speechRate) ||
        speechRate < 0.5 ||
        speechRate > 1.5
      ) {
        return res.status(400).json({
          success: false,
          message: "Speech rate must be between 0.5 and 1.5."
        });
      }

      updates["assistantPreferences.speechRate"] = speechRate;
    }

    if (language !== undefined) {
      if (!["English", "Hindi", "Hinglish"].includes(language)) {
        return res.status(400).json({
          success: false,
          message: "Invalid language preference."
        });
      }

      updates["assistantPreferences.language"] = language;
    }

    if (theme !== undefined) {
      if (!["dark", "light", "system"].includes(theme)) {
        return res.status(400).json({
          success: false,
          message: "Invalid appearance preference."
        });
      }

      updates["assistantPreferences.theme"] = theme;
    }

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({
        success: false,
        message: "No valid settings were provided."
      });
    }

    const user = await User.findByIdAndUpdate(
      req.user._id,
      { $set: updates },
      {
        new: true,
        runValidators: true
      }
    ).select("name email notificationPreferences assistantPreferences");

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found."
      });
    }

    return res.status(200).json({
      success: true,
      message: "Settings updated successfully.",
      settings: {
        name: user.name,
        email: user.email,
        notificationPreferences: user.notificationPreferences,
        assistantPreferences: user.assistantPreferences
      }
    });

  } catch (error) {
    console.error("Update settings error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to update settings."
    });
  }
};

export {
  getSettings,
  updateSettings
};
