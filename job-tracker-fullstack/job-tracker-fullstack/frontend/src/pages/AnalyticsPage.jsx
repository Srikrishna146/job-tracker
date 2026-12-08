import StatsBar from "../components/StatsBar.jsx";
import AnalyticsCharts from "../components/AnalyticsCharts.jsx";
import InsightsPanel from "../components/InsightsPanel.jsx";
import { downloadCsv } from "../utils/csv.js";

export default function AnalyticsPage({ tracker, actions }) {
  const { analytics, stats, applications } = tracker;
  const interviewCount = (stats.INTERVIEW || 0) + (stats.OFFER || 0);
  const interviewRate = stats.total === 0 ? 0 : Math.round((interviewCount / stats.total) * 100);

  return (
    <main className="page page-anim">
      <div className="page-heading">
        <div>
          <h2>Analytics</h2>
          <p className="muted">How your job search is converting, stage by stage.</p>
        </div>
        <div className="heading-actions">
          <button type="button" className="btn btn-secondary" disabled={applications.length === 0}
                  onClick={() => {
                    downloadCsv(applications);
                    actions.toast.success(`Exported ${applications.length} application(s) to CSV.`);
                  }}>
            Export CSV
          </button>
          <button type="button" className="btn btn-ghost" disabled={applications.length === 0}
                  onClick={actions.exportJson}>
            Export JSON
          </button>
          <button type="button" className="btn btn-ghost" onClick={actions.printReport}>
            Print report
          </button>
        </div>
      </div>

      <StatsBar stats={stats} />
      <InsightsPanel applications={applications} />

      <section className="insight-row">
        <article className="card insight">
          <strong>{analytics.response.percent}%</strong>
          <span>Response rate</span>
          <p className="muted">{analytics.response.responded} of {analytics.response.total} moved beyond Applied.</p>
        </article>
        <article className="card insight">
          <strong>{interviewRate}%</strong>
          <span>Reached interview / offer</span>
          <p className="muted">{interviewCount} application(s) at interview stage or beyond.</p>
        </article>
        <article className="card insight">
          <strong>{analytics.upcoming.length}</strong>
          <span>Upcoming interviews</span>
          <p className="muted">Scheduled interview dates from today onwards.</p>
        </article>
      </section>

      <AnalyticsCharts analytics={analytics} total={stats.total} />
    </main>
  );
}
