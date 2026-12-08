import { useEffect, useMemo, useState } from "react";
import {
  loadApplications, saveApplications, STATUSES, STATUS_LABELS,
  normalize, normalizeTags, makeTimelineEntry, todayKey, addDaysToKey, isDateKey,
} from "../storage.js";
import {
  countsByStatus, responseRate, applicationsByMonth, upcomingInterviews,
} from "../utils/analytics.js";

export const SORT_OPTIONS = [
  { value: "date-desc", label: "Date applied (newest)" },
  { value: "date-asc", label: "Date applied (oldest)" },
  { value: "company-asc", label: "Company (A-Z)" },
  { value: "company-desc", label: "Company (Z-A)" },
  { value: "status", label: "Status (pipeline order)" },
  { value: "interview-asc", label: "Interview date (soonest)" },
  { value: "followup-asc", label: "Follow-up date (soonest)" },
];

function sortApplications(list, sortBy) {
  const sorted = [...list];
  switch (sortBy) {
    case "date-asc":
      return sorted.sort((a, b) => (a.appliedDate || "").localeCompare(b.appliedDate || ""));
    case "company-asc":
      return sorted.sort((a, b) => a.company.localeCompare(b.company));
    case "company-desc":
      return sorted.sort((a, b) => b.company.localeCompare(a.company));
    case "status":
      return sorted.sort(
        (a, b) => STATUSES.indexOf(a.status) - STATUSES.indexOf(b.status)
          || a.company.localeCompare(b.company)
      );
    case "interview-asc":
      // Applications without an interview date go last.
      return sorted.sort((a, b) =>
        (a.interviewDate || "9999-12-31").localeCompare(b.interviewDate || "9999-12-31"));
    case "followup-asc":
      return sorted.sort((a, b) =>
        (a.followUpDate || "9999-12-31").localeCompare(b.followUpDate || "9999-12-31"));
    case "date-desc":
    default:
      return sorted.sort((a, b) => (b.appliedDate || "").localeCompare(a.appliedDate || ""));
  }
}

let idCounter = 0;
function newId() {
  idCounter += 1;
  return Date.now() * 1000 + (idCounter % 1000);
}

/** Apply a status change, appending a timeline entry when it actually changes. */
function withStatus(app, status) {
  if (!STATUSES.includes(status) || app.status === status) return app;
  return {
    ...app,
    status,
    timeline: [
      ...(app.timeline || []),
      makeTimelineEntry("status", `Moved from ${STATUS_LABELS[app.status]} to ${STATUS_LABELS[status]}`),
    ],
  };
}

/**
 * Custom hook: CRUD + search/filter/sort + bulk actions + timeline +
 * follow-ups + import, persisted to localStorage.
 */
export function useApplications() {
  const [applications, setApplications] = useState(loadApplications);
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [tagFilter, setTagFilter] = useState("ALL");
  const [search, setSearch] = useState("");
  const [sortBy, setSortBy] = useState("date-desc");
  // Brief skeleton on first paint so the dashboard does not flash empty cards.
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    const t = setTimeout(() => setLoading(false), 350);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    saveApplications(applications);
  }, [applications]);

  const addApplication = (data, followUpDays = 7) => {
    const appliedDate = isDateKey(data.appliedDate) ? data.appliedDate : todayKey();
    const created = normalize({
      ...data,
      id: newId(),
      appliedDate,
      followUpDate: isDateKey(data.followUpDate)
        ? data.followUpDate
        : addDaysToKey(appliedDate, followUpDays),
      timeline: [
        makeTimelineEntry(
          "created",
          `Application created (${STATUS_LABELS[data.status] || "Applied"})`,
          appliedDate
        ),
      ],
    });
    setApplications((prev) => [...prev, created]);
    return created;
  };

  const updateApplication = (id, data) =>
    setApplications((prev) =>
      prev.map((a) => {
        if (a.id !== id) return a;
        const { timeline: _ignored, id: _id, ...rest } = data || {};
        const merged = normalize({ ...a, ...rest, id: a.id, timeline: a.timeline });
        return rest.status && rest.status !== a.status
          ? withStatus({ ...merged, status: a.status }, rest.status)
          : merged;
      })
    );

  const deleteApplication = (id) =>
    setApplications((prev) => prev.filter((a) => a.id !== id));

  const deleteMany = (ids) => {
    const set = new Set(ids);
    setApplications((prev) => prev.filter((a) => !set.has(a.id)));
  };

  /** Move one application to a new status (Kanban drag-and-drop + buttons). */
  const moveApplication = (id, status) => {
    if (!STATUSES.includes(status)) return;
    setApplications((prev) => prev.map((a) => (a.id === id ? withStatus(a, status) : a)));
  };

  /** Move one step forward/backward in the pipeline (Kanban arrow buttons). */
  const stepApplication = (id, direction) =>
    setApplications((prev) =>
      prev.map((a) => {
        if (a.id !== id) return a;
        const next = STATUSES.indexOf(a.status) + direction;
        return next >= 0 && next < STATUSES.length ? withStatus(a, STATUSES[next]) : a;
      })
    );

  /* ---------- bulk actions ---------- */

  const bulkSetStatus = (ids, status) => {
    if (!STATUSES.includes(status)) return;
    const set = new Set(ids);
    setApplications((prev) => prev.map((a) => (set.has(a.id) ? withStatus(a, status) : a)));
  };

  const bulkAddTag = (ids, tag) => {
    const [clean] = normalizeTags([tag]);
    if (!clean) return;
    const set = new Set(ids);
    setApplications((prev) =>
      prev.map((a) =>
        set.has(a.id) ? { ...a, tags: normalizeTags([...(a.tags || []), clean]) } : a
      )
    );
  };

  /* ---------- timeline notes & follow-ups ---------- */

  const addNote = (id, text) => {
    const clean = String(text || "").trim();
    if (!clean) return;
    setApplications((prev) =>
      prev.map((a) =>
        a.id === id
          ? { ...a, timeline: [...(a.timeline || []), makeTimelineEntry("note", clean)] }
          : a
      )
    );
  };

  /** Mark followed up today; next follow-up is today + interval. */
  const markFollowedUp = (id, followUpDays = 7) => {
    const next = addDaysToKey(todayKey(), followUpDays);
    setApplications((prev) =>
      prev.map((a) =>
        a.id === id
          ? {
              ...a,
              followUpDate: next,
              timeline: [
                ...(a.timeline || []),
                makeTimelineEntry("followup", `Followed up; next follow-up ${next}`),
              ],
            }
          : a
      )
    );
    return next;
  };

  /** Push the follow-up out by `days` (from today if already overdue). */
  const snoozeFollowUp = (id, days = 3) => {
    const today = todayKey();
    const current = applications.find((a) => a.id === id);
    const base =
      current && isDateKey(current.followUpDate) && current.followUpDate > today
        ? current.followUpDate
        : today;
    const next = addDaysToKey(base, days);
    setApplications((prev) =>
      prev.map((a) =>
        a.id === id
          ? {
              ...a,
              followUpDate: next,
              timeline: [
                ...(a.timeline || []),
                makeTimelineEntry("followup", `Follow-up snoozed to ${next}`),
              ],
            }
          : a
      )
    );
    return next;
  };

  /* ---------- import ---------- */

  /**
   * Import normalized applications with fresh ids.
   * mode "merge" appends; mode "replace" swaps the whole list.
   */
  const importApplications = (list, mode = "merge") => {
    const prepared = list.map((a) =>
      normalize({
        ...a,
        id: newId(),
        timeline: [
          ...(a.timeline || []),
          makeTimelineEntry("note", "Imported into Job Tracker"),
        ],
      })
    );
    setApplications((prev) => (mode === "replace" ? prepared : [...prev, ...prepared]));
    return prepared.length;
  };

  /* ---------- derived data ---------- */

  const allTags = useMemo(() => {
    const tags = new Map();
    for (const a of applications) {
      for (const tag of a.tags || []) tags.set(tag.toLowerCase(), tag);
    }
    return [...tags.values()].sort((a, b) => a.localeCompare(b));
  }, [applications]);

  const visible = useMemo(() => {
    const query = search.trim().toLowerCase();
    const filtered = applications.filter((a) => {
      if (statusFilter !== "ALL" && a.status !== statusFilter) return false;
      if (
        tagFilter !== "ALL" &&
        !(a.tags || []).some((t) => t.toLowerCase() === tagFilter.toLowerCase())
      ) {
        return false;
      }
      if (!query) return true;
      const haystack = [
        a.company, a.role, a.location, a.notes, STATUS_LABELS[a.status], ...(a.tags || []),
      ].join(" ").toLowerCase();
      return haystack.includes(query);
    });
    return sortApplications(filtered, sortBy);
  }, [applications, statusFilter, tagFilter, search, sortBy]);

  const stats = useMemo(
    () => ({ total: applications.length, ...countsByStatus(applications) }),
    [applications]
  );

  const analytics = useMemo(
    () => ({
      byStatus: countsByStatus(applications),
      byMonth: applicationsByMonth(applications, 6),
      response: responseRate(applications),
      upcoming: upcomingInterviews(applications),
    }),
    [applications]
  );

  return {
    applications, visible, stats, analytics, loading, allTags,
    statusFilter, setStatusFilter, tagFilter, setTagFilter,
    search, setSearch, sortBy, setSortBy,
    addApplication, updateApplication, deleteApplication, deleteMany,
    moveApplication, stepApplication,
    bulkSetStatus, bulkAddTag,
    addNote, markFollowedUp, snoozeFollowUp,
    importApplications,
  };
}
