import { useState } from "react";
import { STATUSES, STATUS_LABELS, STATUS_COLORS, todayKey } from "../storage.js";
import { TagList } from "./EmptyState.jsx";

/**
 * Kanban board: one column per status.
 * Cards move via HTML5 drag-and-drop, arrow buttons (reliable on touch/keyboard),
 * or the status dropdown on each card. Clicking a company opens its detail.
 * Every move appends a timeline entry (handled in useApplications).
 */
export default function KanbanBoard({ applications, onMove, onStep, onOpen }) {
  const [dragId, setDragId] = useState(null);
  const [dropTarget, setDropTarget] = useState(null);
  const today = todayKey();

  const handleDrop = (e, status) => {
    e.preventDefault();
    const id = Number(e.dataTransfer.getData("text/plain")) || dragId;
    if (id) onMove(id, status);
    setDragId(null);
    setDropTarget(null);
  };

  return (
    <section className="kanban" aria-label="Kanban board">
      {STATUSES.map((status, columnIndex) => {
        const cards = applications.filter((a) => a.status === status);
        return (
          <div key={status}
               className={`kanban-column${dropTarget === status ? " drop-target" : ""}`}
               onDragOver={(e) => { e.preventDefault(); setDropTarget(status); }}
               onDragLeave={() => setDropTarget(null)}
               onDrop={(e) => handleDrop(e, status)}>
            <header className="kanban-header">
              <span className="legend-dot" style={{ background: STATUS_COLORS[status] }} />
              <h3>{STATUS_LABELS[status]}</h3>
              <span className="kanban-count">{cards.length}</span>
            </header>

            <div className="kanban-cards">
              {cards.map((app) => (
                <article key={app.id}
                         className={`kanban-card${dragId === app.id ? " dragging" : ""}`}
                         draggable
                         onDragStart={(e) => {
                           setDragId(app.id);
                           e.dataTransfer.setData("text/plain", String(app.id));
                           e.dataTransfer.effectAllowed = "move";
                         }}
                         onDragEnd={() => { setDragId(null); setDropTarget(null); }}>
                  <h4>
                    {onOpen ? (
                      <button type="button" className="title-button" onClick={() => onOpen(app)}>
                        {app.company}
                      </button>
                    ) : (
                      app.company
                    )}
                  </h4>
                  <p className="role">{app.role}</p>
                  <p className="meta">
                    {app.location}
                    {app.appliedDate ? ` · Applied ${app.appliedDate}` : ""}
                  </p>
                  {app.interviewDate && (
                    <p className="meta interview-meta">Interview {app.interviewDate}</p>
                  )}
                  {app.followUpDate && (
                    <p className={`meta${app.followUpDate < today ? " followup-overdue" : ""}`}>
                      Follow up {app.followUpDate}
                    </p>
                  )}
                  <TagList tags={app.tags} />
                  <div className="kanban-actions">
                    <button type="button" className="btn btn-ghost btn-small"
                            disabled={columnIndex === 0}
                            title="Move to previous stage"
                            aria-label={`Move ${app.company} to previous stage`}
                            onClick={() => onStep(app.id, -1)}>&larr;</button>
                    <select aria-label={`Status for ${app.company}`} value={app.status}
                            onChange={(e) => onMove(app.id, e.target.value)}>
                      {STATUSES.map((s) => (
                        <option key={s} value={s}>{STATUS_LABELS[s]}</option>
                      ))}
                    </select>
                    <button type="button" className="btn btn-ghost btn-small"
                            disabled={columnIndex === STATUSES.length - 1}
                            title="Move to next stage"
                            aria-label={`Move ${app.company} to next stage`}
                            onClick={() => onStep(app.id, 1)}>&rarr;</button>
                  </div>
                </article>
              ))}
              {cards.length === 0 && (
                <div className="kanban-empty">
                  <svg viewBox="0 0 24 24" aria-hidden="true" className="kanban-empty-mark">
                    <rect x="3" y="5" width="18" height="14" rx="2" />
                    <path d="M3 10h18" />
                  </svg>
                  <p>No applications here yet.<br />Drag a card into this column.</p>
                </div>
              )}
            </div>
          </div>
        );
      })}
    </section>
  );
}
