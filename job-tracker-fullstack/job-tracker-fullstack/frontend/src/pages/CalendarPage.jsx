import { useMemo } from "react";
import CalendarView, { UpcomingInterviews } from "../components/CalendarView.jsx";
import FollowUpReminders from "../components/FollowUpReminders.jsx";
import { overdueFollowUps } from "../utils/insights.js";

export default function CalendarPage({ tracker, settings, actions }) {
  const reminders = useMemo(
    () => overdueFollowUps(tracker.applications, settings.followUpDays),
    [tracker.applications, settings.followUpDays]
  );

  return (
    <main className="page page-anim">
      <div className="page-heading">
        <div>
          <h2>Calendar &amp; reminders</h2>
          <p className="muted">
            Interview dates (violet) and follow-up dates (amber) from your applications.
          </p>
        </div>
      </div>
      <CalendarView applications={tracker.applications} onOpen={actions.openDetail} />
      <div className="calendar-reminders dashboard-bottom">
        <FollowUpReminders
          reminders={reminders}
          followUpDays={settings.followUpDays}
          onMarkFollowedUp={actions.markFollowedUp}
          onSnooze={actions.snooze}
          onOpen={actions.openDetail}
        />
        <UpcomingInterviews upcoming={tracker.analytics.upcoming} onOpen={actions.openDetail} />
      </div>
    </main>
  );
}
