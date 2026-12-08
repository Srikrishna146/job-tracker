import { tagColor } from "../storage.js";

/** Polished empty state: SVG mark + heading + explanation + optional CTA. */
export default function EmptyState({ title, message, actionLabel, onAction, compact = false }) {
  return (
    <div className={`empty-state${compact ? " empty-compact" : ""}`}>
      <svg viewBox="0 0 64 64" aria-hidden="true" className="empty-mark">
        <defs>
          <linearGradient id="empty-grad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#2563eb" />
            <stop offset="100%" stopColor="#7c3aed" />
          </linearGradient>
        </defs>
        <rect x="8" y="18" width="48" height="34" rx="6" fill="none" stroke="url(#empty-grad)" strokeWidth="2.5" />
        <path d="M24 18v-4a4 4 0 0 1 4-4h8a4 4 0 0 1 4 4v4M8 32h48" fill="none" stroke="url(#empty-grad)" strokeWidth="2.5" />
        <circle cx="32" cy="42" r="3.5" fill="url(#empty-grad)" />
      </svg>
      <h4>{title}</h4>
      {message && <p className="muted">{message}</p>}
      {actionLabel && onAction && (
        <button type="button" className="btn btn-primary btn-small" onClick={onAction}>
          {actionLabel}
        </button>
      )}
    </div>
  );
}

/** Coloured tag label; pass onRemove to render a remove button (form editor). */
export function TagChip({ tag, onRemove }) {
  const color = tagColor(tag);
  return (
    <span
      className="tag-chip"
      style={{ color, background: `${color}1f`, borderColor: `${color}55` }}
    >
      <span className="tag-dot" style={{ background: color }} />
      {tag}
      {onRemove && (
        <button
          type="button"
          className="tag-remove"
          aria-label={`Remove tag ${tag}`}
          onClick={() => onRemove(tag)}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
      )}
    </span>
  );
}

export function TagList({ tags }) {
  if (!tags || tags.length === 0) return null;
  return (
    <div className="tag-list">
      {tags.map((tag) => (
        <TagChip key={tag.toLowerCase()} tag={tag} />
      ))}
    </div>
  );
}
