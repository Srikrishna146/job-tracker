import KanbanBoard from "../components/KanbanBoard.jsx";
import { STATUS_LABELS } from "../storage.js";

export default function KanbanPage({ tracker, actions }) {
  const handleMove = (id, status) => {
    const app = tracker.applications.find((a) => a.id === id);
    if (!app || app.status === status) return;
    tracker.moveApplication(id, status);
    actions.toast.success(`${app.company} moved to ${STATUS_LABELS[status]}.`);
  };

  const handleStep = (id, direction) => {
    const app = tracker.applications.find((a) => a.id === id);
    tracker.stepApplication(id, direction);
    if (app) actions.toast.info(`${app.company} moved ${direction > 0 ? "forward" : "back"} a stage.`);
  };

  return (
    <main className="page page-wide page-anim">
      <div className="page-heading">
        <div>
          <h2>Kanban board</h2>
          <p className="muted">
            Drag cards between columns, use the arrow buttons, or pick a status
            from the dropdown on a card. Click a company for its timeline.
          </p>
        </div>
        <button type="button" className="btn btn-primary" onClick={actions.openAdd}>
          + Add application
        </button>
      </div>
      <KanbanBoard
        applications={tracker.applications}
        onMove={handleMove}
        onStep={handleStep}
        onOpen={actions.openDetail}
      />
    </main>
  );
}
