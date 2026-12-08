import { STATUS_LABELS, todayKey } from "../storage.js";
import { TagList } from "./EmptyState.jsx";

export default function ApplicationCard({
  application, onEdit, onDelete, onOpen, selected, onToggleSelect,
}) {
  const {
    company, role, location, status, appliedDate, interviewDate, followUpDate, notes, tags,
  } = application;
  const followUpOverdue =
    followUpDate && followUpDate < todayKey() && !["OFFER", "REJECTED"].includes(status);

  return (
    <article className={`app-card card${selected ? " selected" : ""}`}>
      <header>
        <div className="app-card-title">
          {onToggleSelect && (
            <input
              type="checkbox"
              className="card-checkbox"
              checked={Boolean(selected)}
              onChange={() => onToggleSelect(application.id)}
              aria-label={`Select ${company} application`}
            />
          )}
          <h3>
            {onOpen ? (
              <button type="button" className="title-button" onClick={() => onOpen(application)}>
                {company}
              </button>
            ) : (
              company
            )}
          </h3>
        </div>
        <span className={`badge badge-${status.toLowerCase()}`}>{STATUS_LABELS[status]}</span>
      </header>
      <p className="role">{role}</p>
      <p className="meta">
        {location}
        {appliedDate ? `${location ? " · " : ""}Applied ${appliedDate}` : ""}
      </p>
      {interviewDate && <p className="meta interview-meta">Interview {interviewDate}</p>}
      {followUpDate && (
        <p className={`meta${followUpOverdue ? " followup-overdue" : ""}`}>
          {followUpOverdue ? "Follow-up overdue since " : "Follow up "}
          {followUpDate}
        </p>
      )}
      <TagList tags={tags} />
      {notes && <p className="notes">{notes}</p>}
      <footer>
        {onOpen && (
          <button type="button" className="btn btn-secondary btn-small"
                  onClick={() => onOpen(application)}>
            Details
          </button>
        )}
        <button type="button" className="btn btn-ghost btn-small" onClick={() => onEdit(application)}>
          Edit
        </button>
        <button type="button" className="btn btn-ghost btn-small btn-danger"
                onClick={() => onDelete(application)}>
          Delete
        </button>
      </footer>
    </article>
  );
}
