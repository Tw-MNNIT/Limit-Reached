import User from "../models/User.js";

const getSettings = async (req, res) => {
  try {
    const user = await User.findById(req.user._id)
      .select("name email notificationPreferences")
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
      dailyNotificationLimit
    } = req.body;

    const updates = {};

    const booleanFields = {
      proactiveAssistance,
      reminderNotifications,
      scheduleNotifications,
      proactiveCheckIns
    };

    for (const [field, value] of Object.entries(booleanFields)) {
      if (value !== undefined) {
        if (typeof value !== "boolean") {
          return res.status(400).json({
            success: false,
            message: `${field} must be a boolean.`
          });
        }

        updates[`notificationPreferences.${field}`] = value;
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
    ).select("name email notificationPreferences");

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
        notificationPreferences: user.notificationPreferences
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