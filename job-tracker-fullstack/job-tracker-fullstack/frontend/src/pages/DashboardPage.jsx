import { useMemo } from "react";
import StatsBar from "../components/StatsBar.jsx";
import AnalyticsCharts from "../components/AnalyticsCharts.jsx";
import { UpcomingInterviews } from "../components/CalendarView.jsx";
import InsightsPanel from "../components/InsightsPanel.jsx";
import FollowUpReminders from "../components/FollowUpReminders.jsx";
import WeeklyGoal from "../components/WeeklyGoal.jsx";
import EmptyState from "../components/EmptyState.jsx";
import { STATUS_LABELS } from "../storage.js";
import { overdueFollowUps } from "../utils/insights.js";

export function DashboardSkeleton() {
  return (
    <main className="page">
      <div className="skeleton-wrap" aria-hidden="true">
        <div className="skeleton skeleton-hero" />
        <div className="stats">
          {Array.from({ length: 6 }, (_, i) => <div key={i} className="skeleton skeleton-stat" />)}
        </div>
        <div className="analytics-grid">
          <div className="skeleton skeleton-chart" />
          <div className="skeleton skeleton-chart" />
        </div>
      </div>
    </main>
  );
}

export default function DashboardPage({ tracker, settings, actions }) {
  const recent = [...tracker.applications].slice(-5).reverse();
  const reminders = useMemo(
    () => overdueFollowUps(tracker.applications, settings.followUpDays),
    [tracker.applications, settings.followUpDays]
  );
  if (tracker.loading) return <DashboardSkeleton />;

  const firstName = settings.name.trim().split(/\s+/)[0];

  return (
    <main className="page page-anim">
      <section className="hero">
        <div className="hero-text">
          <p className="hero-eyebrow">{settings.headline}</p>
          <h2>Welcome back, {firstName}</h2>
          <p className="hero-sub">
            {tracker.stats.total} application{tracker.stats.total === 1 ? "" : "s"} tracked
            {" · "}{tracker.analytics.response.percent}% response rate
            {" · "}{tracker.analytics.upcoming.length} upcoming interview
            {tracker.analytics.upcoming.length === 1 ? "" : "s"}
            {reminders.length > 0 &&
              ` · ${reminders.length} follow-up${reminders.length === 1 ? "" : "s"} overdue`}
          </p>
        </div>
        <div className="hero-actions">
          <button type="button" className="btn btn-hero" onClick={actions.openAdd}>
            + Add application
          </button>
          <button type="button" className="btn btn-hero-ghost" onClick={actions.openPalette}>
            Command palette <kbd>Ctrl K</kbd>
          </button>
        </div>
      </section>

      <StatsBar stats={tracker.stats} />

      <div className="dashboard-grid">
        <WeeklyGoal
          applications={tracker.applications}
          target={settings.weeklyTarget}
          onTargetChange={(weeklyTarget) =>
            actions.updateSettings({ weeklyTarget }, `Weekly target set to ${weeklyTarget}.`)
          }
          onOpenSettings={() => actions.navigate("settings")}
        />
        <FollowUpReminders
          reminders={reminders}
          followUpDays={settings.followUpDays}
          onMarkFollowedUp={actions.markFollowedUp}
          onSnooze={actions.snooze}
          onOpen={actions.openDetail}
        />
      </div>

      <InsightsPanel applications={tracker.applications} />
      <AnalyticsCharts analytics={tracker.analytics} total={tracker.stats.total} />

      <div className="dashboard-bottom">
        <UpcomingInterviews upcoming={tracker.analytics.upcoming} onOpen={actions.openDetail} />
        <article className="card">
          <h3>Recently added</h3>
          {recent.length === 0 ? (
            <EmptyState
              compact
              title="No applications yet"
              message="Add your first application to start building your pipeline."
              actionLabel="Add application"
              onAction={actions.openAdd}
            />
          ) : (
            <ul className="recent-list">
              {recent.map((a) => (
                <li key={a.id}>
                  <div>
                    <button type="button" className="title-button"
                            onClick={() => actions.openDetail(a)}>
                      {a.company}
                    </button>
                    <span>{a.role}</span>
                  </div>
                  <span className={`badge badge-${a.status.toLowerCase()}`}>
                    {STATUS_LABELS[a.status]}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </article>
      </div>
    </main>
  );
}
