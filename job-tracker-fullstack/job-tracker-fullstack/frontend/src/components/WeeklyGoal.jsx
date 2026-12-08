import { useEffect, useState } from "react";
import { weeklyProgress } from "../utils/insights.js";

/**
 * Weekly application goal: animated SVG progress ring for the current
 * Mon-Sun week, streak label, and an inline target editor.
 */
export default function WeeklyGoal({ applications, target, onTargetChange, onOpenSettings }) {
  const progress = weeklyProgress(applications, target);
  const [draft, setDraft] = useState(String(target));
  const [animatedPercent, setAnimatedPercent] = useState(0);

  useEffect(() => setDraft(String(target)), [target]);
  useEffect(() => {
    // Animate the ring from 0 (or the previous value) to the real percent.
    const frame = requestAnimationFrame(() => setAnimatedPercent(progress.percent));
    return () => cancelAnimationFrame(frame);
  }, [progress.percent]);

  const radius = 52;
  const circumference = 2 * Math.PI * radius;
  const dash = (animatedPercent / 100) * circumference;

  const commitTarget = () => {
    const value = Math.round(Number(draft));
    if (Number.isFinite(value) && value >= 1 && value !== target) onTargetChange(value);
    else setDraft(String(target));
  };

  return (
    <article className="card goal-card">
      <h3>Weekly goal</h3>
      <div className="goal-body">
        <div className="goal-ring-wrap">
          <svg viewBox="0 0 128 128" className="goal-ring" role="img"
               aria-label={`${progress.count} of ${progress.target} applications this week`}>
            <defs>
              <linearGradient id="goal-grad" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#2563eb" />
                <stop offset="100%" stopColor="#7c3aed" />
              </linearGradient>
            </defs>
            <circle cx="64" cy="64" r={radius} className="goal-ring-track" />
            <circle
              cx="64" cy="64" r={radius}
              className="goal-ring-fill"
              stroke="url(#goal-grad)"
              strokeDasharray={`${dash} ${circumference}`}
              transform="rotate(-90 64 64)"
            />
            <text x="64" y="62" textAnchor="middle" className="goal-ring-count">
              {progress.count}/{progress.target}
            </text>
            <text x="64" y="82" textAnchor="middle" className="goal-ring-caption">
              this week
            </text>
          </svg>
        </div>
        <div className="goal-details">
          <p className="goal-message">
            {progress.remaining === 0
              ? "Weekly target reached. Excellent momentum!"
              : `${progress.remaining} more application${progress.remaining === 1 ? "" : "s"} to hit your target.`}
          </p>
          <p className="muted">
            Week of {progress.weekStart} to {progress.weekEnd}
            {progress.streak > 0
              ? ` · ${progress.streak}-day application streak`
              : " · Apply today to start a streak"}
          </p>
          <div className="goal-edit">
            <label htmlFor="weekly-target">Target / week</label>
            <input
              id="weekly-target"
              type="number"
              min="1"
              max="100"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onBlur={commitTarget}
              onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
            />
            {onOpenSettings && (
              <button type="button" className="link-button" onClick={onOpenSettings}>
                More in Settings
              </button>
            )}
          </div>
        </div>
      </div>
    </article>
  );
}
