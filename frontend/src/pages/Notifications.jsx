import { useCallback, useEffect, useState } from "react";
import "./Notifications.css";
import {
  Bell,
  Check,
  CheckCheck,
  Clock3,
  X,
  CalendarDays,
  AlarmClock,
  Info,
  RefreshCw,
} from "lucide-react";
import api from "../services/api";

function formatDate(date) {
  if (!date) return "Date not available";

  const parsedDate = new Date(date);

  if (Number.isNaN(parsedDate.getTime())) {
    return "Date not available";
  }

  return parsedDate.toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function getNotificationIcon(type) {
  switch (type) {
    case "reminder_due":
      return AlarmClock;

    case "schedule_upcoming":
      return CalendarDays;

    case "proactive_suggestion":
      return Info;

    default:
      return Bell;
  }
}

function getNotificationLabel(type) {
  switch (type) {
    case "reminder_due":
      return "REMINDER";

    case "schedule_upcoming":
      return "SCHEDULE";

    case "proactive_suggestion":
      return "SUGGESTION";

    default:
      return "JOI UPDATE";
  }
}

export default function Notifications() {
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionLoading, setActionLoading] = useState("");

  const fetchNotifications = useCallback(async () => {
    try {
      setError("");

      const response = await api.get("/notifications");

      setNotifications(response.data.notifications || []);
      setUnreadCount(response.data.unreadCount || 0);
    } catch (err) {
      console.error("Failed to fetch notifications:", err);
      setError(
        err.response?.data?.message ||
          "Unable to load notifications. Please try again."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchNotifications();
  }, [fetchNotifications]);

  async function markAsRead(notificationId) {
    try {
      setActionLoading(notificationId);

      await api.patch(`/notifications/${notificationId}/read`);

      setNotifications((previous) =>
        previous.map((notification) =>
          notification._id === notificationId
            ? { ...notification, status: "read" }
            : notification
        )
      );

      setUnreadCount((previous) => Math.max(0, previous - 1));
    } catch (err) {
      console.error("Failed to mark notification as read:", err);
      setError("Could not update this notification.");
    } finally {
      setActionLoading("");
    }
  }

  async function markAllAsRead() {
    try {
      setActionLoading("all");

      await api.patch("/notifications/read-all");

      setNotifications((previous) =>
        previous.map((notification) => ({
          ...notification,
          status:
            notification.status === "unread"
              ? "read"
              : notification.status,
        }))
      );

      setUnreadCount(0);
    } catch (err) {
      console.error("Failed to mark all notifications as read:", err);
      setError("Could not mark all notifications as read.");
    } finally {
      setActionLoading("");
    }
  }

  async function dismissNotification(notificationId) {
    try {
      setActionLoading(notificationId);

      await api.patch(`/notifications/${notificationId}/dismiss`);

      setNotifications((previous) =>
        previous.filter(
          (notification) => notification._id !== notificationId
        )
      );

      const dismissedNotification = notifications.find(
        (notification) => notification._id === notificationId
      );

      if (dismissedNotification?.status === "unread") {
        setUnreadCount((previous) => Math.max(0, previous - 1));
      }
    } catch (err) {
      console.error("Failed to dismiss notification:", err);
      setError("Could not dismiss this notification.");
    } finally {
      setActionLoading("");
    }
  }

  return (
    <div className="joi-notifications-page">
      <div className="joi-notifications-header">
        <div>
          <div className="joi-notifications-eyebrow">
            YOUR PERSONAL SPACE
          </div>

          <h1>Notifications</h1>

          <p>
            Important reminders and updates, all in one place.
          </p>
        </div>

        <button
          className="joi-notifications-refresh"
          onClick={fetchNotifications}
          disabled={loading}
          title="Refresh notifications"
        >
          <RefreshCw size={16} />
          <span>Refresh</span>
        </button>
      </div>

      <div className="joi-notifications-summary">
        <div className="joi-notifications-summary-icon">
          <Bell size={20} />
        </div>

        <div>
          <strong>
            {unreadCount === 0
              ? "You're all caught up"
              : `${unreadCount} unread ${
                  unreadCount === 1 ? "notification" : "notifications"
                }`}
          </strong>

          <p>
            {unreadCount === 0
              ? "Nothing needs your attention right now."
              : "Here are the updates waiting for you."}
          </p>
        </div>
      </div>

      <div className="joi-notifications-section-heading">
        <div>
          <h2>Recent activity</h2>
          <span>{notifications.length} notifications</span>
        </div>

        {unreadCount > 0 && (
          <button
            className="joi-mark-all-button"
            onClick={markAllAsRead}
            disabled={actionLoading === "all"}
          >
            <CheckCheck size={15} />
            {actionLoading === "all" ? "Updating..." : "Mark all as read"}
          </button>
        )}
      </div>

      {error && (
        <div className="joi-notifications-error">
          {error}
        </div>
      )}

      {loading ? (
        <div className="joi-notifications-state">
          <RefreshCw size={22} className="joi-loading-icon" />
          <p>Loading your notifications...</p>
        </div>
      ) : notifications.length === 0 ? (
        <div className="joi-notifications-empty">
          <div className="joi-notifications-empty-icon">
            <Bell size={27} />
          </div>

          <h3>It's quiet here</h3>

          <p>
            When JOI has an upcoming reminder or an important update,
            you'll find it here.
          </p>
        </div>
      ) : (
        <div className="joi-notifications-list">
          {notifications.map((notification) => {
            const Icon = getNotificationIcon(notification.type);
            const isUnread = notification.status === "unread";
            const isBusy = actionLoading === notification._id;

            return (
              <article
                key={notification._id}
                className={`joi-notification-card ${
                  isUnread ? "unread" : "read"
                }`}
              >
                <div className="joi-notification-icon">
                  <Icon size={19} />
                </div>

                <div className="joi-notification-content">
                  <div className="joi-notification-meta">
                    <span className="joi-notification-type">
                      {getNotificationLabel(notification.type)}
                    </span>

                    {isUnread && (
                      <span className="joi-notification-unread-dot" />
                    )}
                  </div>

                  <h3>{notification.title}</h3>

                  <p>{notification.message}</p>

                  <div className="joi-notification-time">
                    <Clock3 size={13} />
                    <span>
                      {formatDate(
                        notification.scheduledFor ||
                          notification.createdAt
                      )}
                    </span>
                  </div>
                </div>

                <div className="joi-notification-actions">
                  {isUnread && (
                    <button
                      onClick={() => markAsRead(notification._id)}
                      disabled={isBusy}
                      title="Mark as read"
                      aria-label="Mark as read"
                    >
                      <Check size={17} />
                    </button>
                  )}

                  <button
                    onClick={() =>
                      dismissNotification(notification._id)
                    }
                    disabled={isBusy}
                    title="Dismiss notification"
                    aria-label="Dismiss notification"
                  >
                    <X size={17} />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}