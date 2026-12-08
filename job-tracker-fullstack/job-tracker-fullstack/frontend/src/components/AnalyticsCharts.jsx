import { STATUSES, STATUS_LABELS, STATUS_COLORS } from "../storage.js";

/**
 * Analytics charts built with plain SVG/CSS — no chart library.
 * Donut: SVG circles with stroke-dasharray segments.
 * Bars: CSS widths/heights proportional to the max value.
 */

function DonutChart({ byStatus, total }) {
  const radius = 60;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;
  const segments = STATUSES.map((status) => {
    const count = byStatus[status] || 0;
    const fraction = total === 0 ? 0 : count / total;
    const segment = {
      status, count,
      dash: `${fraction * circumference} ${circumference}`,
      dashOffset: -offset * circumference,
    };
    offset += fraction;
    return segment;
  });

  return (
    <div className="donut-wrap">
      <svg viewBox="0 0 160 160" className="donut" role="img"
           aria-label={`Applications by status, ${total} total`}>
        <circle cx="80" cy="80" r={radius} className="donut-track" />
        {segments.filter((s) => s.count > 0).map((s) => (
          <circle key={s.status} cx="80" cy="80" r={radius}
                  fill="none" stroke={STATUS_COLORS[s.status]} strokeWidth="22"
                  strokeDasharray={s.dash} strokeDashoffset={s.dashOffset}
                  transform="rotate(-90 80 80)">
            <title>{STATUS_LABELS[s.status]}: {s.count}</title>
          </circle>
        ))}
        <text x="80" y="76" textAnchor="middle" className="donut-total">{total}</text>
        <text x="80" y="96" textAnchor="middle" className="donut-caption">applications</text>
      </svg>
      <ul className="chart-legend">
        {STATUSES.map((status) => (
          <li key={status}>
            <span className="legend-dot" style={{ background: STATUS_COLORS[status] }} />
            {STATUS_LABELS[status]}
            <strong>{byStatus[status] || 0}</strong>
            <span className="muted">
              {total === 0 ? "0%" : `${Math.round(((byStatus[status] || 0) / total) * 100)}%`}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function StatusBars({ byStatus }) {
  const max = Math.max(1, ...STATUSES.map((s) => byStatus[s] || 0));
  return (
    <div className="bar-rows">
      {STATUSES.map((status) => (
        <div className="bar-row" key={status}>
          <span className="bar-label">{STATUS_LABELS[status]}</span>
          <div className="bar-track">
            <div className="bar-fill"
                 style={{ width: `${((byStatus[status] || 0) / max) * 100}%`,
                          background: STATUS_COLORS[status] }} />
          </div>
          <span className="bar-value">{byStatus[status] || 0}</span>
        </div>
      ))}
    </div>
  );
}

function MonthlyBars({ byMonth }) {
  const max = Math.max(1, ...byMonth.map((m) => m.count));
  return (
    <div className="month-chart" role="img"
         aria-label={`Applications per month: ${byMonth.map((m) => `${m.label} ${m.count}`).join(", ")}`}>
      {byMonth.map((m) => (
        <div className="month-col" key={m.key} title={`${m.label}: ${m.count} application(s)`}>
          <span className="month-value">{m.count}</span>
          <div className="month-bar-track">
            <div className="month-bar" style={{ height: `${(m.count / max) * 100}%` }} />
          </div>
          <span className="month-label">{m.label}</span>
        </div>
      ))}
    </div>
  );
}

export default function AnalyticsCharts({ analytics, total }) {
  const { byStatus, byMonth, response } = analytics;
  return (
    <section className="analytics-grid">
      <article className="card chart-card">
        <h3>Applications by status</h3>
        <DonutChart byStatus={byStatus} total={total} />
      </article>

      <article className="card chart-card">
        <h3>Pipeline breakdown</h3>
        <StatusBars byStatus={byStatus} />
        <div className="response-rate">
          <div>
            <strong>{response.percent}%</strong>
            <span>Response rate</span>
          </div>
          <p className="muted">
            {response.responded} of {response.total} applications moved beyond
            &ldquo;Applied&rdquo; (assessment, interview, offer or rejection).
          </p>
          <div className="bar-track">
            <div className="bar-fill response-fill" style={{ width: `${response.percent}%` }} />
          </div>
        </div>
      </article>

      <article className="card chart-card chart-wide">
        <h3>Applications by month <span className="muted">(last 6 months)</span></h3>
        <MonthlyBars byMonth={byMonth} />
      </article>
    </section>
  );
}
