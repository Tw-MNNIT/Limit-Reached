
import { useCallback, useEffect, useState } from "react";
import api from "../services/api";
import "./Tools.css";

function formatDate(value, timezone = "Asia/Kolkata") {
  if (!value) return "Date not set";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "Invalid date";

  try {
    return new Intl.DateTimeFormat("en-IN", {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone: timezone
    }).format(date);
  } catch {
    return date.toLocaleString("en-IN");
  }
}

function Status({ value }) {
  const normalized = (value || "unknown").toLowerCase();

  return (
    <span className="tools-tag">
      {normalized.replaceAll("_", " ")}
    </span>
  );
}

function EmptyState({ children }) {
  return <div className="tools-empty">{children}</div>;
}

function NotesPanel({ notes }) {
  return (
    <section className="tools-panel">
      <h2 className="tools-panel-title">
        <span>📝</span> Notes
        <span className="tools-count">{notes.length}</span>
      </h2>

      {notes.length === 0 ? (
        <EmptyState>
          No notes saved yet. Ask JOI to create one in chat.
        </EmptyState>
      ) : (
        notes.map((note) => (
          <article key={note._id} className="tools-item">
            <h3 className="tools-item-title">{note.title}</h3>

            <p className="tools-detail">
              {note.content.length > 220
                ? `${note.content.slice(0, 220)}…`
                : note.content}
            </p>

            {note.tags?.map((tag, index) => (
              <span key={`${note._id}-${index}`} className="tools-tag">
                {tag}
              </span>
            ))}

            <p className="tools-detail tools-date">
              Updated: {formatDate(note.updatedAt)}
            </p>
          </article>
        ))
      )}
    </section>
  );
}

function RemindersPanel({ reminders }) {
  return (
    <section className="tools-panel">
      <h2 className="tools-panel-title">
        <span>🔔</span> Reminders
        <span className="tools-count">{reminders.length}</span>
      </h2>

      {reminders.length === 0 ? (
        <EmptyState>
          No reminders yet. Ask JOI to create one in chat.
        </EmptyState>
      ) : (
        reminders.map((reminder) => (
          <article key={reminder._id} className="tools-item">
            <h3 className="tools-item-title">{reminder.title}</h3>

            {reminder.description && (
              <p className="tools-detail">{reminder.description}</p>
            )}

            <p className="tools-detail tools-date">
              Due: {formatDate(reminder.dueAt, reminder.timezone)}
            </p>

            <Status value={reminder.status} />
          </article>
        ))
      )}
    </section>
  );
}

function SchedulesPanel({ schedules }) {
  return (
    <section className="tools-panel">
      <h2 className="tools-panel-title">
        <span>📅</span> Schedule
        <span className="tools-count">{schedules.length}</span>
      </h2>

      {schedules.length === 0 ? (
        <EmptyState>
          No scheduled events yet. Ask JOI to schedule one in chat.
        </EmptyState>
      ) : (
        schedules.map((schedule) => (
          <article key={schedule._id} className="tools-item">
            <h3 className="tools-item-title">{schedule.title}</h3>

            {schedule.description && (
              <p className="tools-detail">{schedule.description}</p>
            )}

            <p className="tools-detail tools-date">
              Starts: {formatDate(schedule.startAt, schedule.timezone)}
            </p>

            {schedule.endAt && (
              <p className="tools-detail tools-date">
                Ends: {formatDate(schedule.endAt, schedule.timezone)}
              </p>
            )}

            {schedule.location && (
              <p className="tools-detail">
                Location: {schedule.location}
              </p>
            )}

            <Status value={schedule.status} />
          </article>
        ))
      )}
    </section>
  );
}

export default function Tools() {
  const [data, setData] = useState({
    notes: [],
    reminders: [],
    schedules: [],
    counts: {
      notes: 0,
      pendingReminders: 0,
      upcomingSchedules: 0
    }
  });

  const [activeTab, setActiveTab] = useState("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadTools = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const response = await api.get("/tools/overview");

      if (!response.data?.success || !response.data?.data) {
        throw new Error(
          response.data?.message ||
          "The server returned an invalid response."
        );
      }

      setData(response.data.data);
    } catch (err) {
      console.error("Tools dashboard error:", err);

      setError(
        err.response?.data?.message ||
        err.message ||
        "Unable to load your tools. Please try again."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadTools();
  }, [loadTools]);

  const tabs = [
    { id: "all", label: "All tools" },
    { id: "notes", label: "Notes" },
    { id: "reminders", label: "Reminders" },
    { id: "schedules", label: "Schedules" }
  ];

  return (
    <main className="section-page tools-page">

      {/* HEADER */}
      <header className="tools-header">
        <div className="tools-heading">
          <div className="tools-eyebrow">
            <span className="tools-eyebrow-dot" />
            YOUR PERSONAL WORKSPACE
          </div>

          <h1 className="tools-title">Your Tools</h1>

          <p className="tools-subtitle">
            Everything JOI saves and organizes for you, all in one place.
          </p>
        </div>

        <button
          type="button"
          className="tools-refresh"
          onClick={loadTools}
          disabled={loading}
        >
          <span className={loading ? "tools-refresh-icon spinning" : "tools-refresh-icon"}>
            ↻
          </span>
          {loading ? "Loading..." : "Refresh"}
        </button>
      </header>

      {/* ERROR */}
      {error && (
        <div className="tools-message" role="alert">
          <span>{error}</span>

          <button type="button" onClick={loadTools}>
            Try again
          </button>
        </div>
      )}

      {/* STATISTICS */}
      <section className="tools-stats">

        <div className="tools-stat">
          <div className="tools-stat-top">
            <span className="tools-stat-icon notes-icon">✎</span>
            <span className="tools-stat-label">SAVED NOTES</span>
          </div>
          <div className="tools-stat-value">{data.counts.notes}</div>
          <div className="tools-stat-caption">Your stored knowledge</div>
        </div>

        <div className="tools-stat">
          <div className="tools-stat-top">
            <span className="tools-stat-icon reminders-icon">◷</span>
            <span className="tools-stat-label">PENDING REMINDERS</span>
          </div>
          <div className="tools-stat-value">
            {data.counts.pendingReminders}
          </div>
          <div className="tools-stat-caption">Things to remember</div>
        </div>

        <div className="tools-stat">
          <div className="tools-stat-top">
            <span className="tools-stat-icon schedules-icon">▦</span>
            <span className="tools-stat-label">SCHEDULED EVENTS</span>
          </div>
          <div className="tools-stat-value">
            {data.counts.upcomingSchedules}
          </div>
          <div className="tools-stat-caption">Coming up in your schedule</div>
        </div>

      </section>

      {/* FILTER TABS */}
      <nav className="tools-toolbar" aria-label="Filter tools">
        <div className="tools-toolbar-heading">
          <h2>Saved information</h2>
          <p>Browse your notes, reminders and schedules.</p>
        </div>

        <div className="tools-tabs">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`tools-tab ${
                activeTab === tab.id ? "active" : ""
              }`}
              aria-pressed={activeTab === tab.id}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </nav>

      {/* CONTENT */}
      {loading && !error ? (
        <EmptyState>
          <span className="tools-loading-symbol">✧</span>
          <p>Loading your saved tools...</p>
        </EmptyState>
      ) : (
        <div className="tools-grid">

          {(activeTab === "all" || activeTab === "notes") && (
            <NotesPanel notes={data.notes} />
          )}

          {(activeTab === "all" || activeTab === "reminders") && (
            <RemindersPanel reminders={data.reminders} />
          )}

          {(activeTab === "all" || activeTab === "schedules") && (
            <SchedulesPanel schedules={data.schedules} />
          )}

        </div>
      )}

      <div className="tools-footer">
        <span className="tools-footer-star">✧</span>
        Organized with JOI
      </div>

    </main>
  );
}
