import { useMemo, useState } from "react";
import { STATUSES, STATUS_LABELS } from "../storage.js";
import { SORT_OPTIONS } from "../hooks/useApplications.js";
import ApplicationCard from "../components/ApplicationCard.jsx";
import EmptyState from "../components/EmptyState.jsx";
import { downloadCsv } from "../utils/csv.js";

export default function ApplicationsPage({ tracker, actions }) {
  const {
    visible, applications, statusFilter, setStatusFilter, tagFilter, setTagFilter,
    search, setSearch, sortBy, setSortBy, allTags,
  } = tracker;
  const [selectedIds, setSelectedIds] = useState(() => new Set());
  const [bulkTag, setBulkTag] = useState("");

  const selected = useMemo(
    () => applications.filter((a) => selectedIds.has(a.id)),
    [applications, selectedIds]
  );
  const allVisibleSelected =
    visible.length > 0 && visible.every((a) => selectedIds.has(a.id));
  const filtersActive = Boolean(search) || statusFilter !== "ALL" || tagFilter !== "ALL";

  const toggleSelect = (id) =>
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const toggleSelectAll = () =>
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allVisibleSelected) visible.forEach((a) => next.delete(a.id));
      else visible.forEach((a) => next.add(a.id));
      return next;
    });

  const clearFilters = () => {
    setSearch("");
    setStatusFilter("ALL");
    setTagFilter("ALL");
  };

  return (
    <main className="page page-anim">
      <div className="page-heading">
        <div>
          <h2>Applications</h2>
          <p className="muted">
            Showing {visible.length} of {applications.length} application(s).
            Press <kbd>/</kbd> to search, <kbd>n</kbd> to add.
          </p>
        </div>
        <div className="heading-actions">
          <button type="button" className="btn btn-primary" onClick={actions.openAdd}>
            + Add application
          </button>
          <button type="button" className="btn btn-secondary" onClick={actions.importData}>
            Import
          </button>
          <button type="button" className="btn btn-ghost" disabled={visible.length === 0}
                  onClick={() => {
                    downloadCsv(visible);
                    actions.toast.success(`Exported ${visible.length} application(s) to CSV.`);
                  }}>
            Export CSV (shown)
          </button>
          <button type="button" className="btn btn-ghost" disabled={applications.length === 0}
                  onClick={actions.exportJson}>
            Export JSON
          </button>
        </div>
      </div>

      <div className="filters card">
        <label className="filter-search">Search
          <input id="app-search" placeholder="Company, role, location, tag, notes or status"
                 value={search} onChange={(e) => setSearch(e.target.value)} />
        </label>
        <label>Status
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="ALL">All statuses</option>
            {STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABELS[s]}</option>)}
          </select>
        </label>
        <label>Tag
          <select value={tagFilter} onChange={(e) => setTagFilter(e.target.value)}>
            <option value="ALL">All tags</option>
            {allTags.map((tag) => <option key={tag} value={tag}>{tag}</option>)}
          </select>
        </label>
        <label>Sort by
          <select value={sortBy} onChange={(e) => setSortBy(e.target.value)}>
            {SORT_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
        </label>
        {filtersActive && (
          <button type="button" className="btn btn-ghost" onClick={clearFilters}>
            Clear filters
          </button>
        )}
      </div>

      <div className="select-row">
        <label className="checkbox-label">
          <input type="checkbox" checked={allVisibleSelected} onChange={toggleSelectAll}
                 disabled={visible.length === 0} />
          Select all shown ({visible.length})
        </label>
        {selected.length > 0 && <span className="muted">{selected.length} selected</span>}
      </div>

      {selected.length > 0 && (
        <div className="bulk-bar" role="toolbar" aria-label="Bulk actions">
          <strong>{selected.length} selected</strong>
          <label className="bulk-field">
            Set status
            <select
              defaultValue=""
              onChange={(e) => {
                if (!e.target.value) return;
                tracker.bulkSetStatus([...selectedIds], e.target.value);
                actions.toast.success(
                  `Moved ${selected.length} application(s) to ${STATUS_LABELS[e.target.value]}.`
                );
                e.target.value = "";
              }}
            >
              <option value="" disabled>Choose...</option>
              {STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABELS[s]}</option>)}
            </select>
          </label>
          <span className="bulk-field">
            <input
              placeholder="Tag to add"
              value={bulkTag}
              onChange={(e) => setBulkTag(e.target.value)}
              aria-label="Tag to add to selected applications"
            />
            <button type="button" className="btn btn-secondary btn-small"
                    disabled={!bulkTag.trim()}
                    onClick={() => {
                      tracker.bulkAddTag([...selectedIds], bulkTag);
                      actions.toast.success(`Added tag "${bulkTag.trim()}" to ${selected.length} application(s).`);
                      setBulkTag("");
                    }}>
              Add tag
            </button>
          </span>
          <button type="button" className="btn btn-ghost btn-small"
                  onClick={() => {
                    downloadCsv(selected, "job-applications-selected.csv");
                    actions.toast.success(`Exported ${selected.length} selected application(s) to CSV.`);
                  }}>
            Export selected CSV
          </button>
          <button type="button" className="btn btn-ghost btn-small btn-danger"
                  onClick={() =>
                    actions.requestDelete(selected, () => setSelectedIds(new Set()))
                  }>
            Delete selected
          </button>
          <button type="button" className="btn btn-ghost btn-small"
                  onClick={() => setSelectedIds(new Set())}>
            Clear selection
          </button>
        </div>
      )}

      <section className="grid">
        {visible.map((app) => (
          <ApplicationCard
            key={app.id}
            application={app}
            selected={selectedIds.has(app.id)}
            onToggleSelect={toggleSelect}
            onOpen={actions.openDetail}
            onEdit={actions.openEdit}
            onDelete={(a) => actions.requestDelete([a])}
          />
        ))}
        {visible.length === 0 && (
          <div className="card empty-card">
            {applications.length === 0 ? (
              <EmptyState
                title="No applications yet"
                message="Start tracking your job search by adding your first application."
                actionLabel="Add application"
                onAction={actions.openAdd}
              />
            ) : (
              <EmptyState
                title="Nothing matches those filters"
                message="Try a different search term, status or tag."
                actionLabel="Clear filters"
                onAction={clearFilters}
              />
            )}
          </div>
        )}
      </section>
    </main>
  );
}
