
import { useCallback, useEffect, useState } from "react";
import api from "../services/api";

const styles = {
  page: {
    width: "100%",
    maxWidth: "1200px",
    margin: "0 auto",
    padding: "28px 24px",
    boxSizing: "border-box",
    color: "var(--text-primary, inherit)"
  },
  header: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    flexWrap: "wrap",
    gap: "16px",
    marginBottom: "28px"
  },
  subtitle: {
    margin: "7px 0 0",
    opacity: 0.7,
    fontSize: "14px"
  },
  refresh: {
    padding: "10px 16px",
    borderRadius: "9px",
    border: "1px solid var(--border-color, #ccc)",
    background: "var(--card-background, transparent)",
    color: "inherit",
    cursor: "pointer",
    fontWeight: 600
  },
  stats: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
    gap: "15px",
    marginBottom: "28px"
  },
  stat: {
    padding: "19px",
    border: "1px solid var(--border-color, #ddd)",
    borderRadius: "13px",
    background: "var(--card-background, transparent)"
  },
  statLabel: {
    fontSize: "13px",
    opacity: 0.7,
    marginBottom: "9px"
  },
  statValue: {
    fontSize: "27px",
    fontWeight: 700
  },
  toolbar: {
    display: "flex",
    gap: "9px",
    flexWrap: "wrap",
    marginBottom: "20px"
  },
  tab: {
    border: "1px solid var(--border-color, #ccc)",
    borderRadius: "9px",
    padding: "9px 15px",
    background: "transparent",
    color: "inherit",
    cursor: "pointer",
    fontSize: "13px",
    fontWeight: 600
  },
  activeTab: {
    background: "var(--accent-color, #635bdb)",
    color: "#fff",
    borderColor: "transparent"
  },
  grid: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 300px), 1fr))",
    gap: "16px",
    alignItems: "start"
  },
  panel: {
    border: "1px solid var(--border-color, #ddd)",
    borderRadius: "13px",
    padding: "18px",
    background: "var(--card-background, transparent)",
    minWidth: 0
  },
  panelTitle: {
    fontSize: "17px",
    fontWeight: 700,
    margin: "0 0 15px"
  },
  item: {
    padding: "13px 0",
    borderTop: "1px solid var(--border-color, #ddd)",
    overflowWrap: "anywhere"
  },
  itemTitle: {
    fontSize: "14px",
    fontWeight: 650,
    margin: "0 0 6px"
  },
  detail: {
    fontSize: "13px",
    lineHeight: 1.55,
    opacity: 0.75,
    margin: "5px 0"
  },
  tag: {
    display: "inline-block",
    fontSize: "11px",
    padding: "4px 8px",
    borderRadius: "20px",
    border: "1px solid var(--border-color, #ccc)",
    margin: "5px 5px 0 0"
  },
  empty: {
    padding: "22px 10px",
    textAlign: "center",
    opacity: 0.65,
    fontSize: "13px"
  },
  message: {
    padding: "14px 16px",
    borderRadius: "10px",
    marginBottom: "18px",
    fontSize: "13px"
  }
};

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
    <span style={styles.tag}>
      {normalized.replaceAll("_", " ")}
    </span>
  );
}

function EmptyState({ children }) {
  return <div style={styles.empty}>{children}</div>;
}

function NotesPanel({ notes }) {
  return (
    <section style={styles.panel}>
      <h2 style={styles.panelTitle}>📝 Notes ({notes.length})</h2>

      {notes.length === 0 ? (
        <EmptyState>No notes saved yet. Ask JOI to create one in chat.</EmptyState>
      ) : (
        notes.map((note) => (
          <article key={note._id} style={styles.item}>
            <h3 style={styles.itemTitle}>{note.title}</h3>
            <p style={styles.detail}>
              {note.content.length > 220
                ? `${note.content.slice(0, 220)}…`
                : note.content}
            </p>

            {note.tags?.map((tag, index) => (
              <span key={`${note._id}-${index}`} style={styles.tag}>
                {tag}
              </span>
            ))}

            <p style={styles.detail}>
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
    <section style={styles.panel}>
      <h2 style={styles.panelTitle}>🔔 Reminders ({reminders.length})</h2>

      {reminders.length === 0 ? (
        <EmptyState>No reminders yet. Ask JOI to create one in chat.</EmptyState>
      ) : (
        reminders.map((reminder) => (
          <article key={reminder._id} style={styles.item}>
            <h3 style={styles.itemTitle}>{reminder.title}</h3>

            {reminder.description && (
              <p style={styles.detail}>{reminder.description}</p>
            )}

            <p style={styles.detail}>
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
    <section style={styles.panel}>
      <h2 style={styles.panelTitle}>📅 Schedule ({schedules.length})</h2>

      {schedules.length === 0 ? (
        <EmptyState>No scheduled events yet. Ask JOI to schedule one in chat.</EmptyState>
      ) : (
        schedules.map((schedule) => (
          <article key={schedule._id} style={styles.item}>
            <h3 style={styles.itemTitle}>{schedule.title}</h3>

            {schedule.description && (
              <p style={styles.detail}>{schedule.description}</p>
            )}

            <p style={styles.detail}>
              Starts: {formatDate(schedule.startAt, schedule.timezone)}
            </p>

            {schedule.endAt && (
              <p style={styles.detail}>
                Ends: {formatDate(schedule.endAt, schedule.timezone)}
              </p>
            )}

            {schedule.location && (
              <p style={styles.detail}>Location: {schedule.location}</p>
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
          response.data?.message || "The server returned an invalid response."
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
    <main style={styles.page}>
      <header style={styles.header}>
        <div>
          <h1 style={{ margin: 0, fontSize: "26px" }}>Your Tools</h1>
          <p style={styles.subtitle}>
            Manage and view the information JOI saves for you.
          </p>
        </div>

        <button
          type="button"
          style={styles.refresh}
          onClick={loadTools}
          disabled={loading}
        >
          {loading ? "Loading..." : "↻ Refresh"}
        </button>
      </header>

      {error && (
        <div
          role="alert"
          style={{
            ...styles.message,
            color: "#d65a5a",
            border: "1px solid currentColor"
          }}
        >
          {error}
          <button
            type="button"
            onClick={loadTools}
            style={{ ...styles.tab, marginLeft: "12px" }}
          >
            Try again
          </button>
        </div>
      )}

      <div style={styles.stats}>
        <div style={styles.stat}>
          <div style={styles.statLabel}>Saved notes</div>
          <div style={styles.statValue}>{data.counts.notes}</div>
        </div>

        <div style={styles.stat}>
          <div style={styles.statLabel}>Pending reminders</div>
          <div style={styles.statValue}>{data.counts.pendingReminders}</div>
        </div>

        <div style={styles.stat}>
          <div style={styles.statLabel}>Scheduled events</div>
          <div style={styles.statValue}>{data.counts.upcomingSchedules}</div>
        </div>
      </div>

      <nav style={styles.toolbar} aria-label="Filter tools">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            style={{
              ...styles.tab,
              ...(activeTab === tab.id ? styles.activeTab : {})
            }}
            aria-pressed={activeTab === tab.id}
          >
            {tab.label}
          </button>
        ))}
      </nav>

      {loading && !error ? (
        <EmptyState>Loading your saved tools...</EmptyState>
      ) : (
        <div style={styles.grid}>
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
    </main>
  );
}
