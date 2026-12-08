import { useState } from "react";
import { STATUSES, STATUS_LABELS, todayKey } from "../storage.js";
import { TagList } from "./EmptyState.jsx";

const TIMELINE_LABELS = {
  created: "Created",
  status: "Status",
  note: "Note",
  followup: "Follow-up",
};

/**
 * Application detail (rendered inside a Modal): summary, status changer,
 * follow-up actions and the chronological notes timeline with add-note box.
 */
export default function ApplicationDetail({
  application, onEdit, onDelete, onStatusChange, onAddNote,
  onMarkFollowedUp, onSnooze, followUpDays = 7,
}) {
  const [note, setNote] = useState("");
  const a = application;
  const timeline = [...(a.timeline || [])].sort((x, y) => x.at.localeCompare(y.at));
  const followUpOverdue =
    a.followUpDate && a.followUpDate < todayKey() && !["OFFER", "REJECTED"].includes(a.status);

  const submitNote = (e) => {
    e.preventDefault();
    if (!note.trim()) return;
    onAddNote(a.id, note);
    setNote("");
  };

  return (
    <div className="detail">
      <div className="detail-head">
        <div>
          <p className="detail-role">{a.role}</p>
          <p className="meta">
            {[a.location, a.appliedDate && `Applied ${a.appliedDate}`].filter(Boolean).join(" · ")}
          </p>
        </div>
        <span className={`badge badge-${a.status.toLowerCase()}`}>{STATUS_LABELS[a.status]}</span>
      </div>

      <dl className="detail-grid">
        <div><dt>Interview date</dt><dd>{a.interviewDate || "Not scheduled"}</dd></div>
        <div>
          <dt>Follow-up date</dt>
          <dd className={followUpOverdue ? "followup-overdue" : ""}>
            {a.followUpDate || "Not set"}{followUpOverdue ? " (overdue)" : ""}
          </dd>
        </div>
        <div className="detail-wide">
          <dt>Tags</dt>
          <dd>{a.tags?.length ? <TagList tags={a.tags} /> : "No tags"}</dd>
        </div>
        {a.notes && (
          <div className="detail-wide"><dt>Notes</dt><dd>{a.notes}</dd></div>
        )}
      </dl>

      <div className="detail-actions">
        <label className="detail-status">
          Status
          <select value={a.status} onChange={(e) => onStatusChange(a, e.target.value)}>
            {STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABELS[s]}</option>)}
          </select>
        </label>
        <button type="button" className="btn btn-secondary btn-small"
                onClick={() => onMarkFollowedUp(a)}>
          Mark followed up (+{followUpDays}d)
        </button>
        <button type="button" className="btn btn-ghost btn-small" onClick={() => onSnooze(a)}>
          Snooze follow-up +3d
        </button>
        <span className="detail-actions-spacer" />
        <button type="button" className="btn btn-ghost btn-small" onClick={() => onEdit(a)}>
          Edit
        </button>
        <button type="button" className="btn btn-ghost btn-small btn-danger"
                onClick={() => onDelete(a)}>
          Delete
        </button>
      </div>

      <h4 className="timeline-heading">Timeline</h4>
      <ol className="timeline">
        {timeline.map((entry) => (
          <li key={entry.id} className={`timeline-item timeline-${entry.type}`}>
            <span className="timeline-dot" aria-hidden="true" />
            <div>
              <p className="timeline-text">{entry.text}</p>
              <p className="timeline-meta">
                {TIMELINE_LABELS[entry.type] || "Note"} · {entry.at}
              </p>
            </div>
          </li>
        ))}
      </ol>

      <form className="add-note" onSubmit={submitNote}>
        <label htmlFor="detail-note">Add a note</label>
        <div className="add-note-row">
          <input
            id="detail-note"
            placeholder="e.g. Recruiter replied, assessment link received..."
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
          <button type="submit" className="btn btn-primary" disabled={!note.trim()}>
            Add note
          </button>
        </div>
      </form>
    </div>
  );
}
