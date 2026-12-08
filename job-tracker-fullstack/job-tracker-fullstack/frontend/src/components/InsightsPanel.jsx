import { useMemo } from "react";
import {
  conversionFunnel, bestResponseDay, topLocation, staleApplications,
} from "../utils/insights.js";
import { responseRate } from "../utils/analytics.js";
import EmptyState from "./EmptyState.jsx";

const FUNNEL_COLORS = ["#2563eb", "#d97706", "#7c3aed", "#16a34a"];

/**
 * Smart insights: conversion funnel + response rate, best response day,
 * top location and stale applications. All computed by pure helpers.
 */
export default function InsightsPanel({ applications }) {
  const insights = useMemo(
    () => ({
      funnel: conversionFunnel(applications),
      bestDay: bestResponseDay(applications),
      location: topLocation(applications),
      stale: staleApplications(applications),
      response: responseRate(applications),
    }),
    [applications]
  );
  const { funnel, bestDay, location, stale, response } = insights;
  const maxCount = Math.max(1, ...funnel.map((f) => f.count));

  return (
    <section className="insights-grid" aria-label="Smart insights">
      <article className="card funnel-card">
        <h3>Conversion funnel</h3>
        {applications.length === 0 ? (
          <EmptyState
            compact
            title="No data yet"
            message="Add applications to see how they convert stage by stage."
          />
        ) : (
          <div className="funnel">
            {funnel.map((stage, i) => (
              <div key={stage.stage} className="funnel-row">
                <span className="funnel-label">{stage.stage}</span>
                <div className="funnel-track">
                  <div
                    className="funnel-bar"
                    style={{
                      width: `${Math.max(stage.count === 0 ? 0 : 6, (stage.count / maxCount) * 100)}%`,
                      background: `linear-gradient(90deg, ${FUNNEL_COLORS[i]}, ${FUNNEL_COLORS[i]}bb)`,
                    }}
                  >
                    <strong>{stage.count}</strong>
                  </div>
                </div>
                <span className="funnel-meta">
                  {stage.conversionFromPrev === null
                    ? `${stage.conversionFromStart}% of total`
                    : `${stage.conversionFromPrev}% from ${funnel[i - 1].stage}`}
                </span>
              </div>
            ))}
            <p className="muted funnel-note">
              Based on current status. Rejected applications count only in the
              Applied stage, since their furthest stage is unknown.
            </p>
          </div>
        )}
      </article>

      <article className="card insight-tiles">
        <h3>Smart insights</h3>
        <ul className="insight-list">
          <li>
            <strong>{response.percent}%</strong>
            <div>
              <span>Response rate</span>
              <p className="muted">{response.responded} of {response.total} moved beyond Applied.</p>
            </div>
          </li>
          <li>
            <strong>{bestDay ? bestDay.day.slice(0, 3) : "—"}</strong>
            <div>
              <span>Best day to apply</span>
              <p className="muted">
                {bestDay
                  ? `${bestDay.day}: ${bestDay.rate}% response (${bestDay.responded}/${bestDay.total} applications).`
                  : "Not enough data yet — needs 5+ dated applications."}
              </p>
            </div>
          </li>
          <li>
            <strong>{location ? location.count : "—"}</strong>
            <div>
              <span>Top location</span>
              <p className="muted">
                {location
                  ? `${location.location} (${location.count} application${location.count === 1 ? "" : "s"}).`
                  : "No locations recorded yet."}
              </p>
            </div>
          </li>
          <li>
            <strong className={stale.length ? "text-warning" : ""}>{stale.length}</strong>
            <div>
              <span>Stale applications</span>
              <p className="muted">
                {stale.length
                  ? `Open for 14+ days with no decision: ${stale.slice(0, 3).map((a) => a.company).join(", ")}${stale.length > 3 ? "..." : ""}. Consider a follow-up.`
                  : "Nothing has been waiting 14+ days. Nice and fresh."}
              </p>
            </div>
          </li>
        </ul>
      </article>
    </section>
  );
}
