import { useMemo, useState } from "react";
import { STATUS_LABELS } from "../storage.js";
import { toDateKey, daysUntil } from "../utils/analytics.js";
import EmptyState from "./EmptyState.jsx";

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["January", "February", "March", "April", "May", "June",
                "July", "August", "September", "October", "November", "December"];

function reminderLabel(dateKey) {
  const days = daysUntil(dateKey);
  if (days === 0) return "Today";
  if (days === 1) return "Tomorrow";
  return `In ${days} days`;
}

/** Upcoming interview reminders, soonest first. */
export function UpcomingInterviews({ upcoming, onOpen }) {
  return (
    <article className="card">
      <h3>Upcoming interviews</h3>
      {upcoming.length === 0 ? (
        <EmptyState
          compact
          title="No upcoming interviews"
          message="Add an interview date to an application and it will appear here as a reminder."
        />
      ) : (
        <ul className="reminder-list">
          {upcoming.map((a) => (
            <li key={a.id} className="reminder">
              <div className="reminder-date">
                <strong>{a.interviewDate.slice(8, 10)}</strong>
                <span>{MONTHS[Number(a.interviewDate.slice(5, 7)) - 1].slice(0, 3)}</span>
              </div>
              <div className="reminder-body">
                {onOpen ? (
                  <button type="button" className="title-button" onClick={() => onOpen(a)}>
                    {a.company}
                  </button>
                ) : (
                  <strong>{a.company}</strong>
                )}
                <span>{a.role} · {STATUS_LABELS[a.status]}</span>
              </div>
              <span className={`badge ${daysUntil(a.interviewDate) <= 1 ? "badge-urgent" : "badge-interview"}`}>
                {reminderLabel(a.interviewDate)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </article>
  );
}

/**
 * Month calendar highlighting interview dates (violet) and follow-up dates
 * (amber), with prev/next navigation and a per-day detail list.
 */
export default function CalendarView({ applications, onOpen }) {
  const today = new Date();
  const [cursor, setCursor] = useState(
    () => new Date(today.getFullYear(), today.getMonth(), 1)
  );
  const [selected, setSelected] = useState(toDateKey(today));

  const { interviewsByDate, followUpsByDate } = useMemo(() => {
    const interviews = {};
    const followUps = {};
    for (const a of applications) {
      if (a.interviewDate) (interviews[a.interviewDate] ||= []).push(a);
      if (a.followUpDate) (followUps[a.followUpDate] ||= []).push(a);
    }
    return { interviewsByDate: interviews, followUpsByDate: followUps };
  }, [applications]);

  const year = cursor.getFullYear();
  const month = cursor.getMonth();
  const firstWeekday = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const cells = [
    ...Array.from({ length: firstWeekday }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];
  const todayKey = toDateKey(today);
  const selectedInterviews = interviewsByDate[selected] || [];
  const selectedFollowUps = followUpsByDate[selected] || [];

  const moveMonth = (delta) => setCursor(new Date(year, month + delta, 1));

  const dayList = (list, kind) => (
    <ul className="reminder-list">
      {list.map((a) => (
        <li key={`${kind}-${a.id}`} className="reminder">
          <div className="reminder-body">
            {onOpen ? (
              <button type="button" className="title-button" onClick={() => onOpen(a)}>
                {a.company}
              </button>
            ) : (
              <strong>{a.company}</strong>
            )}
            <span>{a.role}{a.location ? ` · ${a.location}` : ""} · {kind}</span>
          </div>
          <span className={`badge ${kind === "Interview" ? "badge-interview" : "badge-assessment"}`}>
            {STATUS_LABELS[a.status]}
          </span>
        </li>
      ))}
    </ul>
  );

  return (
    <div className="calendar-layout">
      <article className="card calendar-card">
        <header className="calendar-header">
          <button type="button" className="btn btn-ghost btn-small"
                  onClick={() => moveMonth(-1)} aria-label="Previous month">&larr;</button>
          <h3>{MONTHS[month]} {year}</h3>
          <div>
            <button type="button" className="btn btn-ghost btn-small"
                    onClick={() => { setCursor(new Date(today.getFullYear(), today.getMonth(), 1)); setSelected(todayKey); }}>
              Today
            </button>
            <button type="button" className="btn btn-ghost btn-small"
                    onClick={() => moveMonth(1)} aria-label="Next month">&rarr;</button>
          </div>
        </header>

        <div className="calendar-grid calendar-weekdays">
          {WEEKDAYS.map((d) => <span key={d}>{d}</span>)}
        </div>
        <div className="calendar-grid">
          {cells.map((day, i) => {
            if (day === null) return <span key={`blank-${i}`} className="calendar-cell blank" />;
            const key = toDateKey(new Date(year, month, day));
            const dayInterviews = interviewsByDate[key] || [];
            const dayFollowUps = followUpsByDate[key] || [];
            const classes = ["calendar-cell",
              key === todayKey ? "today" : "",
              key === selected ? "selected" : "",
              dayInterviews.length ? "has-interview" : "",
              dayFollowUps.length ? "has-followup" : ""].join(" ");
            const title = [
              ...dayInterviews.map((a) => `${a.company} interview`),
              ...dayFollowUps.map((a) => `Follow up ${a.company}`),
            ].join(", ");
            return (
              <button type="button" key={key} className={classes}
                      onClick={() => setSelected(key)} title={title || undefined}>
                <span>{day}</span>
                {(dayInterviews.length > 0 || dayFollowUps.length > 0) && (
                  <span className="calendar-dots">
                    {dayInterviews.slice(0, 3).map((a) => (
                      <span key={`i-${a.id}`} className="calendar-dot" />
                    ))}
                    {dayFollowUps.slice(0, 3).map((a) => (
                      <span key={`f-${a.id}`} className="calendar-dot calendar-dot-followup" />
                    ))}
                  </span>
                )}
              </button>
            );
          })}
        </div>
        <p className="muted calendar-hint">
          <span className="calendar-dot" /> interview
          {"  "}
          <span className="calendar-dot calendar-dot-followup" /> follow-up.
          Select a day to see details.
        </p>
      </article>

      <div className="calendar-side">
        <article className="card">
          <h3>{selected === todayKey ? "Today" : selected}</h3>
          {selectedInterviews.length === 0 && selectedFollowUps.length === 0 ? (
            <EmptyState
              compact
              title="Nothing scheduled"
              message="No interviews or follow-ups on this day."
            />
          ) : (
            <>
              {selectedInterviews.length > 0 && dayList(selectedInterviews, "Interview")}
              {selectedFollowUps.length > 0 && dayList(selectedFollowUps, "Follow-up")}
            </>
          )}
        </article>
      </div>
    </div>
  );
}
