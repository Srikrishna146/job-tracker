import EmptyState from "./EmptyState.jsx";

/**
 * Overdue follow-ups with quick actions: mark followed up, snooze +3 days,
 * or open the application detail.
 * `reminders` comes from overdueFollowUps() in utils/insights.js.
 */
export default function FollowUpReminders({
  reminders, onMarkFollowedUp, onSnooze, onOpen, followUpDays = 7,
}) {
  return (
    <article className="card">
      <h3>
        Follow-up reminders
        {reminders.length > 0 && <span className="badge badge-urgent heading-badge">{reminders.length} overdue</span>}
      </h3>
      {reminders.length === 0 ? (
        <EmptyState
          compact
          title="All caught up"
          message={`No overdue follow-ups. Anything still waiting after ${followUpDays} days will show up here.`}
        />
      ) : (
        <ul className="reminder-list">
          {reminders.map(({ application: a, dueDate, daysOverdue, reason }) => (
            <li key={a.id} className="reminder reminder-followup">
              <div className="reminder-body">
                <button type="button" className="title-button" onClick={() => onOpen(a)}>
                  {a.company}
                </button>
                <span>
                  {a.role} · {reason} · due {dueDate} ({daysOverdue} day{daysOverdue === 1 ? "" : "s"} overdue)
                </span>
              </div>
              <div className="reminder-actions">
                <button type="button" className="btn btn-secondary btn-small"
                        onClick={() => onMarkFollowedUp(a)}>
                  Followed up
                </button>
                <button type="button" className="btn btn-ghost btn-small"
                        onClick={() => onSnooze(a)}>
                  Snooze +3d
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </article>
  );
}
