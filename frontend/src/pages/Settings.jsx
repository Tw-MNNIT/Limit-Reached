
import { useEffect, useState } from "react";
import "./Settings.css";
import {
  Settings as SettingsIcon,
  Bell,
  CalendarDays,
  Sparkles,
  Clock3,
  Save,
  RefreshCw,
  ShieldCheck,
  Globe,
  Volume2,
  Languages,
  Palette,
  Gauge
} from "lucide-react";

import api from "../services/api";

const defaultPreferences = {
  proactiveAssistance: true,
  reminderNotifications: true,
  scheduleNotifications: true,
  proactiveCheckIns: false,
  timezone: "Asia/Kolkata",
  dailyNotificationLimit: 5,

  voiceResponses: true,
  speechRate: 1,
  language: "English",
  theme: "dark"
};

const preferenceGroups = [
  {
    title: "Personal assistance",
    description: "Control how JOI proactively supports you.",
    items: [
      {
        key: "proactiveAssistance",
        title: "Proactive assistance",
        description:
          "Allow JOI to use your preferences and upcoming plans to provide timely assistance.",
        icon: Sparkles
      },
      {
        key: "proactiveCheckIns",
        title: "Proactive check-ins",
        description:
          "Let JOI occasionally check in about your ongoing goals and projects.",
        icon: Bell
      }
    ]
  },
  {
    title: "Notifications",
    description: "Choose which updates you want to receive.",
    items: [
      {
        key: "reminderNotifications",
        title: "Reminder notifications",
        description:
          "Receive notifications when your reminders are due.",
        icon: Clock3
      },
      {
        key: "scheduleNotifications",
        title: "Schedule notifications",
        description:
          "Receive notifications about your upcoming events and schedules.",
        icon: CalendarDays
      }
    ]
  }
];

export default function Settings() {
  const [preferences, setPreferences] = useState(defaultPreferences);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [user, setUser] = useState({
    name: "",
    email: ""
  });

  useEffect(() => {
    let isMounted = true;

    async function fetchSettings() {
      try {
        setError("");

        const response = await api.get("/settings");

        if (!isMounted) return;

        const settings = response.data.settings;

        setUser({
          name: settings.name || "",
          email: settings.email || ""
        });

        setPreferences({
          ...defaultPreferences,
          ...(settings.notificationPreferences || {}),
          ...(settings.assistantPreferences || {})
        });

        const savedTheme =
          settings.assistantPreferences?.theme || "dark";

        applyTheme(savedTheme);
      } catch (err) {
        console.error("Failed to fetch settings:", err);

        if (isMounted) {
          setError(
            err.response?.data?.message ||
              "Unable to load your settings. Please try again."
          );
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    }

    fetchSettings();

    return () => {
      isMounted = false;
    };
  }, []);

  function applyTheme(theme) {
    const resolvedTheme =
      theme === "system"
        ? window.matchMedia("(prefers-color-scheme: light)").matches
          ? "light"
          : "dark"
        : theme;

    document.documentElement.setAttribute(
      "data-theme",
      resolvedTheme
    );
  }

  function updatePreference(key, value) {
    setPreferences((previous) => ({
      ...previous,
      [key]: value
    }));

    setSuccess("");

    if (key === "theme") {
      applyTheme(value);
    }
  }

  async function saveSettings(event) {
    event.preventDefault();

    try {
      setSaving(true);
      setError("");
      setSuccess("");

      const response = await api.patch("/settings", {
        proactiveAssistance: preferences.proactiveAssistance,
        reminderNotifications: preferences.reminderNotifications,
        scheduleNotifications: preferences.scheduleNotifications,
        proactiveCheckIns: preferences.proactiveCheckIns,
        timezone: preferences.timezone,
        dailyNotificationLimit: preferences.dailyNotificationLimit,

        voiceResponses: preferences.voiceResponses,
        speechRate: preferences.speechRate,
        language: preferences.language,
        theme: preferences.theme
      });

      const settings = response.data.settings;

      setPreferences({
        ...defaultPreferences,
        ...(settings.notificationPreferences || {}),
        ...(settings.assistantPreferences || {})
      });

      applyTheme(
        settings.assistantPreferences?.theme || preferences.theme
      );

      setSuccess("Your settings have been saved successfully.");
    } catch (err) {
      console.error("Failed to save settings:", err);

      setError(
        err.response?.data?.message ||
          "Unable to save your settings. Please try again."
      );
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <div className="joi-settings-page">
        <div className="joi-settings-state">
          <RefreshCw size={22} className="joi-loading-icon" />
          <p>Loading your settings...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="joi-settings-page">
      <div className="joi-settings-header">
        <div>
          <div className="joi-settings-eyebrow">
            YOUR PERSONAL SPACE
          </div>

          <h1>Settings</h1>

          <p>
            Customize how JOI communicates with you and supports your goals.
          </p>
        </div>

        <div className="joi-settings-header-icon">
          <SettingsIcon size={23} />
        </div>
      </div>

      {error && (
        <div className="joi-settings-message error">
          {error}
        </div>
      )}

      {success && (
        <div className="joi-settings-message success">
          <ShieldCheck size={16} />
          {success}
        </div>
      )}

      <form onSubmit={saveSettings}>
        <section className="joi-settings-profile">
          <div className="joi-settings-profile-icon">
            <span>
              {(user.name || "U").charAt(0).toUpperCase()}
            </span>
          </div>

          <div className="joi-settings-profile-info">
            <h2>{user.name || "JOI User"}</h2>
            <p>{user.email}</p>
          </div>

          <div className="joi-settings-account-label">
            ACCOUNT
          </div>
        </section>

        {preferenceGroups.map((group) => (
          <section
            className="joi-settings-section"
            key={group.title}
          >
            <div className="joi-settings-section-heading">
              <h2>{group.title}</h2>
              <p>{group.description}</p>
            </div>

            <div className="joi-settings-options">
              {group.items.map((item) => {
                const Icon = item.icon;

                return (
                  <div
                    className="joi-settings-option"
                    key={item.key}
                  >
                    <div className="joi-settings-option-icon">
                      <Icon size={19} />
                    </div>

                    <div className="joi-settings-option-content">
                      <h3>{item.title}</h3>
                      <p>{item.description}</p>
                    </div>

                    <label className="joi-settings-toggle">
                      <input
                        type="checkbox"
                        checked={preferences[item.key]}
                        onChange={(event) =>
                          updatePreference(
                            item.key,
                            event.target.checked
                          )
                        }
                      />

                      <span className="joi-settings-toggle-slider" />
                    </label>
                  </div>
                );
              })}
            </div>
          </section>
        ))}

        {/* Voice preferences */}
        <section className="joi-settings-section">
          <div className="joi-settings-section-heading">
            <h2>Voice preferences</h2>
            <p>
              Customize how JOI speaks to you.
            </p>
          </div>

          <div className="joi-settings-options">
            <div className="joi-settings-option">
              <div className="joi-settings-option-icon">
                <Volume2 size={19} />
              </div>

              <div className="joi-settings-option-content">
                <h3>Voice responses</h3>
                <p>
                  Allow JOI to read responses aloud when you use the Listen feature.
                </p>
              </div>

              <label className="joi-settings-toggle">
                <input
                  type="checkbox"
                  checked={preferences.voiceResponses}
                  onChange={(event) =>
                    updatePreference(
                      "voiceResponses",
                      event.target.checked
                    )
                  }
                />

                <span className="joi-settings-toggle-slider" />
              </label>
            </div>

            <div className="joi-settings-option">
              <div className="joi-settings-option-icon">
                <Gauge size={19} />
              </div>

              <div className="joi-settings-option-content">
                <h3>Speech speed</h3>
                <p>
                  Adjust how quickly JOI speaks.
                </p>
              </div>

              <div className="joi-settings-control">
                <strong>
                  {preferences.speechRate.toFixed(1)}x
                </strong>

                <input
                  type="range"
                  min="0.5"
                  max="1.5"
                  step="0.1"
                  value={preferences.speechRate}
                  onChange={(event) =>
                    updatePreference(
                      "speechRate",
                      Number(event.target.value)
                    )
                  }
                />
              </div>
            </div>
          </div>
        </section>

        {/* Language preferences */}
        <section className="joi-settings-section">
          <div className="joi-settings-section-heading">
            <h2>Language preferences</h2>
            <p>
              Choose your preferred language for JOI's responses.
            </p>
          </div>

          <div className="joi-settings-option">
            <div className="joi-settings-option-icon">
              <Languages size={19} />
            </div>

            <div className="joi-settings-option-content">
              <h3>Preferred language</h3>
              <p>
                Your language preference for conversations.
              </p>
            </div>

            <select
              className="joi-settings-select"
              value={preferences.language}
              onChange={(event) =>
                updatePreference("language", event.target.value)
              }
            >
              <option value="English">English</option>
              <option value="Hindi">Hindi</option>
              <option value="Hinglish">Hinglish</option>
            </select>
          </div>
        </section>

        {/* Appearance */}
        <section className="joi-settings-section">
          <div className="joi-settings-section-heading">
            <h2>Appearance</h2>
            <p>
              Choose how the JOI interface looks.
            </p>
          </div>

          <div className="joi-settings-option">
            <div className="joi-settings-option-icon">
              <Palette size={19} />
            </div>

            <div className="joi-settings-option-content">
              <h3>Theme</h3>
              <p>
                Select your preferred interface theme.
              </p>
            </div>

            <select
              className="joi-settings-select"
              value={preferences.theme}
              onChange={(event) =>
                updatePreference("theme", event.target.value)
              }
            >
              <option value="dark">Dark</option>
              <option value="light">Light</option>
              <option value="system">System default</option>
            </select>
          </div>
        </section>

        {/* Regional preferences */}
        <section className="joi-settings-section">
          <div className="joi-settings-section-heading">
            <h2>Regional preferences</h2>
            <p>
              Configure how JOI handles your local time and notifications.
            </p>
          </div>

          <div className="joi-settings-options">
            <div className="joi-settings-option">
              <div className="joi-settings-option-icon">
                <Globe size={19} />
              </div>

              <div className="joi-settings-option-content">
                <h3>Timezone</h3>
                <p>
                  Used to interpret your schedules and upcoming events.
                </p>
              </div>

              <input
                className="joi-settings-text-input"
                type="text"
                value={preferences.timezone}
                onChange={(event) =>
                  updatePreference("timezone", event.target.value)
                }
                placeholder="Asia/Kolkata"
                required
              />
            </div>

            <div className="joi-settings-option">
              <div className="joi-settings-option-icon">
                <Bell size={19} />
              </div>

              <div className="joi-settings-option-content">
                <h3>Daily notification limit</h3>
                <p>
                  Maximum number of notifications JOI can send you per day.
                </p>
              </div>

              <select
                className="joi-settings-select"
                value={preferences.dailyNotificationLimit}
                onChange={(event) =>
                  updatePreference(
                    "dailyNotificationLimit",
                    Number(event.target.value)
                  )
                }
              >
                {[1, 2, 3, 5, 8, 10, 15, 20].map((limit) => (
                  <option key={limit} value={limit}>
                    {limit}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </section>

        <div className="joi-settings-footer">
          <p>
            Your preferences help JOI provide a more relevant experience.
          </p>

          <button
            type="submit"
            className="joi-settings-save"
            disabled={saving}
          >
            {saving ? (
              <RefreshCw size={16} className="joi-loading-icon" />
            ) : (
              <Save size={16} />
            )}

            {saving ? "Saving..." : "Save changes"}
          </button>
        </div>
      </form>
    </div>
  );
}
