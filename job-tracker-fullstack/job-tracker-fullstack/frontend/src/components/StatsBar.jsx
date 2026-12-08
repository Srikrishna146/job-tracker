import { STATUSES, STATUS_LABELS, STATUS_COLORS } from "../storage.js";

export default function StatsBar({ stats }) {
  return (
    <section className="stats" aria-label="Application counts by status">
      <div className="stat-card card">
        <span className="stat-dot" style={{ background: "var(--color-text)" }} />
        <strong>{stats.total}</strong>
        <span>Total</span>
      </div>
      {STATUSES.map((status) => (
        <div className="stat-card card" key={status}>
          <span className="stat-dot" style={{ background: STATUS_COLORS[status] }} />
          <strong>{stats[status] || 0}</strong>
          <span>{STATUS_LABELS[status]}</span>
        </div>
      ))}
    </section>
  );
}
