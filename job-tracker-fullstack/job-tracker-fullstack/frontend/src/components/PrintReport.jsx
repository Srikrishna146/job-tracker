import { STATUSES, STATUS_LABELS, todayKey } from "../storage.js";
import { conversionFunnel } from "../utils/insights.js";
import { responseRate } from "../utils/analytics.js";

/**
 * Print-only report (hidden on screen, shown by @media print).
 * "Print report" actions simply call window.print().
 */
export default function PrintReport({ applications, settings, stats }) {
  const funnel = conversionFunnel(applications);
  const response = responseRate(applications);
  const sorted = [...applications].sort((a, b) =>
    (b.appliedDate || "").localeCompare(a.appliedDate || "")
  );

  return (
    <section className="print-report" aria-hidden="true">
      <header className="print-header">
        <div>
          <h1>Job Application Report</h1>
          <p>{settings.name}{settings.headline ? ` · ${settings.headline}` : ""}</p>
          {settings.targetRole && <p>Target role: {settings.targetRole}</p>}
        </div>
        <p>Generated {todayKey()}</p>
      </header>

      <h2>Summary</h2>
      <table className="print-table">
        <thead>
          <tr>
            <th>Total</th>
            {STATUSES.map((s) => <th key={s}>{STATUS_LABELS[s]}</th>)}
            <th>Response rate</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>{stats.total}</td>
            {STATUSES.map((s) => <td key={s}>{stats[s] || 0}</td>)}
            <td>{response.percent}% ({response.responded}/{response.total})</td>
          </tr>
        </tbody>
      </table>

      <h2>Conversion funnel</h2>
      <table className="print-table">
        <thead>
          <tr><th>Stage</th><th>Count</th><th>Conversion from previous</th><th>% of total</th></tr>
        </thead>
        <tbody>
          {funnel.map((stage) => (
            <tr key={stage.stage}>
              <td>{stage.stage}</td>
              <td>{stage.count}</td>
              <td>{stage.conversionFromPrev === null ? "—" : `${stage.conversionFromPrev}%`}</td>
              <td>{stage.conversionFromStart}%</td>
            </tr>
          ))}
        </tbody>
      </table>

      <h2>Applications ({sorted.length})</h2>
      <table className="print-table">
        <thead>
          <tr>
            <th>Company</th><th>Role</th><th>Location</th><th>Status</th>
            <th>Applied</th><th>Interview</th><th>Follow-up</th><th>Tags</th>
          </tr>
        </thead>
        <tbody>
          {sorted.map((a) => (
            <tr key={a.id}>
              <td>{a.company}</td>
              <td>{a.role}</td>
              <td>{a.location}</td>
              <td>{STATUS_LABELS[a.status]}</td>
              <td>{a.appliedDate}</td>
              <td>{a.interviewDate}</td>
              <td>{a.followUpDate}</td>
              <td>{(a.tags || []).join(", ")}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
