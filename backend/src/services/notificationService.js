
import User from "../models/User.js";
import Reminder from "../models/Reminder.js";
import Schedule from "../models/Schedule.js";
import Notification from "../models/Notification.js";
import Memory from "../models/Memory.js";

const CHECK_INTERVAL_MS = 60 * 1000;
const LOOKAHEAD_MINUTES = 24 * 60;
const RECOVERY_HOURS = 24;
const MAX_ITEMS_PER_USER = 50;
const MAX_WEEKLY_CHECK_INS = 2;

let workerInterval = null;
let workerRunning = false;

// Get the calendar date in a user's timezone.
const getDateParts = (date, timezone) => {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).formatToParts(date);

  const values = Object.fromEntries(
    parts.map((part) => [part.type, part.value])
  );

  return {
    year: Number(values.year),
    month: Number(values.month),
    day: Number(values.day)
  };
};

// Calculate the UTC offset at a particular instant.
const getTimezoneOffset = (date, timezone) => {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23"
  }).formatToParts(date);

  const values = Object.fromEntries(
    parts.map((part) => [part.type, part.value])
  );

  const representedAsUTC = Date.UTC(
    Number(values.year),
    Number(values.month) - 1,
    Number(values.day),
    Number(values.hour),
    Number(values.minute),
    Number(values.second)
  );

  const wholeSecondTimestamp =
    Math.floor(date.getTime() / 1000) * 1000;

  return representedAsUTC - wholeSecondTimestamp;
};

// Convert midnight in a timezone into its correct UTC instant.
const getZonedMidnightUtc = (
  year,
  month,
  day,
  timezone
) => {
  const utcGuess = Date.UTC(year, month - 1, day);
  let result = utcGuess;

  for (let i = 0; i < 3; i++) {
    const offset = getTimezoneOffset(
      new Date(result),
      timezone
    );

    result = utcGuess - offset;
  }

  return new Date(result);
};

// Get exact UTC boundaries of the user's local day.
const getLocalDayBoundaries = (date, timezone) => {
  const { year, month, day } = getDateParts(
    date,
    timezone
  );

  const nextDay = new Date(
    Date.UTC(year, month - 1, day + 1)
  );

  return {
    start: getZonedMidnightUtc(
      year,
      month,
      day,
      timezone
    ),
    end: getZonedMidnightUtc(
      nextDay.getUTCFullYear(),
      nextDay.getUTCMonth() + 1,
      nextDay.getUTCDate(),
      timezone
    )
  };
};

const formatEventTime = (date, timezone) => {
  return new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: timezone
  }).format(date);
};

const getDailyNotificationCount = async (
  userId,
  timezone
) => {
  const { start, end } = getLocalDayBoundaries(
    new Date(),
    timezone
  );

  return Notification.countDocuments({
    user: userId,
    createdAt: {
      $gte: start,
      $lt: end
    }
  });
};

const createNotification = async ({
  userId,
  type,
  title,
  message,
  dedupeKey,
  relatedModel = null,
  relatedId = null,
  scheduledFor = null
}) => {
  try {
    await Notification.create({
      user: userId,
      type,
      title,
      message,
      dedupeKey,
      relatedModel,
      relatedId,
      scheduledFor
    });

    return true;
  } catch (error) {
    if (error.code === 11000) {
      return false;
    }

    throw error;
  }
};

// Get Monday's UTC date as the weekly identifier.
const getWeekKey = (date) => {
  const monday = new Date(date);
  const day = monday.getUTCDay() || 7;

  monday.setUTCDate(
    monday.getUTCDate() - day + 1
  );

  return monday.toISOString().slice(0, 10);
};

// Reject memories describing one-time events.
const isOngoingPlan = (memory) => {
  const text = `${memory.title || ""} ${memory.summary || ""}`
    .toLowerCase();

  const oneTimeIndicators =
    /\b(?:class|meeting|test|exam|appointment|event|deadline|interview|lecture)\b.{0,50}\b(?:scheduled|set for|on|at)\b|\b(?:scheduled for|set for)\b|\b(?:completed|finished|cancelled|canceled|was scheduled|took place)\b/i;

  if (oneTimeIndicators.test(text)) {
    return false;
  }

  const ongoingIndicators =
    /\b(?:ongoing|currently|working on|building|developing|preparing for|learning|studying|practicing|long.term goal|career goal|personal goal|project|habit|progress)\b/i;

  return ongoingIndicators.test(text);
};

// Generate check-ins only when explicitly enabled.
const processProactiveCheckIns = async ({
  user,
  notificationCount,
  dailyLimit
}) => {
  if (notificationCount >= dailyLimit) {
    return 0;
  }

  const now = new Date();
  const weekKey = getWeekKey(now);

  const weekStart = new Date(
    `${weekKey}T00:00:00.000Z`
  );

  // Count check-ins already created this week.
  const existingWeeklyCheckIns =
    await Notification.countDocuments({
      user: user._id,
      type: "proactive_suggestion",
      dedupeKey: /^checkin:/,
      createdAt: {
        $gte: weekStart
      }
    });

  let weeklyCount = existingWeeklyCheckIns;
  let dailyCount = notificationCount;
  let createdCount = 0;

  if (weeklyCount >= MAX_WEEKLY_CHECK_INS) {
    return 0;
  }

  const memories = await Memory.find({
    userId: user._id,
    isArchived: false,
    status: "active",
    timelineStatus: "current",
    category: "plans",
    importance: {
      $gte: 3
    }
  })
    .sort({
      importance: -1,
      lastMentionedAt: -1
    })
    .limit(20)
    .select("_id title summary importance")
    .lean();

  for (const memory of memories) {
    if (weeklyCount >= MAX_WEEKLY_CHECK_INS) {
      break;
    }

    if (dailyCount >= dailyLimit) {
      break;
    }

    if (!isOngoingPlan(memory)) {
      continue;
    }

    const created = await createNotification({
      userId: user._id,
      type: "proactive_suggestion",
      title: `Quick check-in: ${memory.title}`,
      message:
        `You previously mentioned this ongoing plan: ${memory.summary}. ` +
        "How is it progressing? Would you like to update your plan?",
      dedupeKey: `checkin:${memory._id}:${weekKey}`,
      relatedModel: "Memory",
      relatedId: memory._id,
      scheduledFor: now
    });

    if (created) {
      createdCount++;
      weeklyCount++;
      dailyCount++;
    }
  }

  return createdCount;
};

// Process all notifications for one user.
const processUserNotifications = async (user) => {
  const preferences = user.notificationPreferences || {};

  if (preferences.proactiveAssistance === false) {
    return;
  }

  const timezone =
    preferences.timezone || "Asia/Kolkata";

  const dailyLimit =
    preferences.dailyNotificationLimit || 5;

  let notificationCount =
    await getDailyNotificationCount(
      user._id,
      timezone
    );

  if (notificationCount >= dailyLimit) {
    return;
  }

  const now = new Date();

  const recoveryStart = new Date(
    now.getTime() -
      RECOVERY_HOURS * 60 * 60 * 1000
  );

  const lookAhead = new Date(
    now.getTime() +
      LOOKAHEAD_MINUTES * 60 * 1000
  );

  // REMINDER NOTIFICATIONS
  if (preferences.reminderNotifications !== false) {
    const reminders = await Reminder.find({
      user: user._id,
      status: "pending",
      dueAt: {
        $gte: recoveryStart,
        $lte: lookAhead
      }
    })
      .sort({
        dueAt: 1
      })
      .limit(MAX_ITEMS_PER_USER)
      .lean();

    for (const reminder of reminders) {
      if (notificationCount >= dailyLimit) {
        break;
      }

      const reminderTimezone =
        reminder.timezone || timezone;

      const isPastDue =
        new Date(reminder.dueAt) < now;

      const created = await createNotification({
        userId: user._id,
        type: "reminder_due",
        title: isPastDue
          ? `Missed reminder: ${reminder.title}`
          : `Upcoming reminder: ${reminder.title}`,
        message: isPastDue
          ? `Your reminder was due ${formatEventTime(
              reminder.dueAt,
              reminderTimezone
            )}.`
          : `Your reminder is due ${formatEventTime(
              reminder.dueAt,
              reminderTimezone
            )}.`,
        dedupeKey: `reminder:${reminder._id}:upcoming`,
        relatedModel: "Reminder",
        relatedId: reminder._id,
        scheduledFor: reminder.dueAt
      });

      if (created) {
        notificationCount++;
      }
    }
  }

  // SCHEDULE NOTIFICATIONS
  if (
    preferences.scheduleNotifications !== false &&
    notificationCount < dailyLimit
  ) {
    const schedules = await Schedule.find({
      user: user._id,
      status: "scheduled",
      startAt: {
        $gte: recoveryStart,
        $lte: lookAhead
      }
    })
      .sort({
        startAt: 1
      })
      .limit(MAX_ITEMS_PER_USER)
      .lean();

    for (const schedule of schedules) {
      if (notificationCount >= dailyLimit) {
        break;
      }

      const scheduleTimezone =
        schedule.timezone || timezone;

      const isPast =
        new Date(schedule.startAt) < now;

      const created = await createNotification({
        userId: user._id,
        type: "schedule_upcoming",
        title: isPast
          ? `Recent event: ${schedule.title}`
          : `Upcoming event: ${schedule.title}`,
        message: isPast
          ? `Your event was scheduled for ${formatEventTime(
              schedule.startAt,
              scheduleTimezone
            )}.`
          : `Your event is scheduled for ${formatEventTime(
              schedule.startAt,
              scheduleTimezone
            )}.`,
        dedupeKey: `schedule:${schedule._id}:upcoming`,
        relatedModel: "Schedule",
        relatedId: schedule._id,
        scheduledFor: schedule.startAt
      });

      if (created) {
        notificationCount++;
      }
    }
  }

  // PROACTIVE CHECK-INS
  // These require a separate, explicit opt-in.
  if (
    preferences.proactiveCheckIns === true &&
    notificationCount < dailyLimit
  ) {
    const createdCount = await processProactiveCheckIns({
      user,
      notificationCount,
      dailyLimit
    });

    notificationCount += createdCount;
  }
};

// Run the worker for all eligible users.
export const runNotificationWorker = async () => {
  if (workerRunning) {
    return;
  }

  workerRunning = true;

  try {
    const users = await User.find({
      "notificationPreferences.proactiveAssistance": {
        $ne: false
      }
    }).select(
      "_id notificationPreferences"
    );

    for (const user of users) {
      try {
        await processUserNotifications(user);
      } catch (error) {
        console.error(
          `JOI notification worker failed for user ${user._id}:`,
          error.message
        );
      }
    }
  } catch (error) {
    console.error(
      "JOI notification worker error:",
      error.message
    );
  } finally {
    workerRunning = false;
  }
};

export const startNotificationWorker = () => {
  if (workerInterval) {
    return;
  }

  console.log("JOI notification worker started.");

  runNotificationWorker();

  workerInterval = setInterval(
    runNotificationWorker,
    CHECK_INTERVAL_MS
  );
};

export const stopNotificationWorker = () => {
  if (workerInterval) {
    clearInterval(workerInterval);
    workerInterval = null;
  }

  console.log("JOI notification worker stopped.");
};
