import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useApplications } from "./hooks/useApplications.js";
import {
  loadSettings, saveSettings, normalizeSettings, initialsOf, STATUS_LABELS,
} from "./storage.js";
import { downloadCsv, downloadJson, csvToApplications, jsonToApplications } from "./utils/csv.js";
import { overdueFollowUps } from "./utils/insights.js";
import { ToastProvider, useToast } from "./components/Toasts.jsx";
import Modal from "./components/Modal.jsx";
import CommandPalette from "./components/CommandPalette.jsx";
import ApplicationForm from "./components/ApplicationForm.jsx";
import ApplicationDetail from "./components/ApplicationDetail.jsx";
import PrintReport from "./components/PrintReport.jsx";
import DashboardPage from "./pages/DashboardPage.jsx";
import ApplicationsPage from "./pages/ApplicationsPage.jsx";
import KanbanPage from "./pages/KanbanPage.jsx";
import AnalyticsPage from "./pages/AnalyticsPage.jsx";
import CalendarPage from "./pages/CalendarPage.jsx";
import SettingsPage from "./pages/SettingsPage.jsx";

/** Small inline SVG icons (stroke style, no emoji, no icon library). */
const ICONS = {
  dashboard: (
    <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="8" height="8" rx="1.5" /><rect x="13" y="3" width="8" height="5" rx="1.5" /><rect x="13" y="10" width="8" height="11" rx="1.5" /><rect x="3" y="13" width="8" height="8" rx="1.5" /></svg>
  ),
  applications: (
    <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="7" width="18" height="13" rx="2" /><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 13h18" /></svg>
  ),
  kanban: (
    <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="5" height="16" rx="1" /><rect x="10" y="4" width="5" height="11" rx="1" /><rect x="17" y="4" width="4" height="14" rx="1" /></svg>
  ),
  analytics: (
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20V10M10 20V4M16 20v-8M22 20H2" /></svg>
  ),
  calendar: (
    <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4" /></svg>
  ),
  settings: (
    <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="3.2" /><path d="M19.4 15a1.7 1.7 0 0 0 .34 1.87l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06A1.7 1.7 0 0 0 15 19.4a1.7 1.7 0 0 0-1 1.55V21a2 2 0 1 1-4 0v-.09A1.7 1.7 0 0 0 9 19.4a1.7 1.7 0 0 0-1.87.34l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.7 1.7 0 0 0 4.6 15a1.7 1.7 0 0 0-1.55-1H3a2 2 0 1 1 0-4h.09A1.7 1.7 0 0 0 4.6 9a1.7 1.7 0 0 0-.34-1.87l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.7 1.7 0 0 0 9 4.6a1.7 1.7 0 0 0 1-1.55V3a2 2 0 1 1 4 0v.09a1.7 1.7 0 0 0 1 1.51 1.7 1.7 0 0 0 1.87-.34l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.7 1.7 0 0 0 19.4 9c.24.6.86 1 1.51 1H21a2 2 0 1 1 0 4h-.09a1.7 1.7 0 0 0-1.51 1z" /></svg>
  ),
  sun: (
    <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></svg>
  ),
  moon: (
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 12.8A9 9 0 1 1 11.2 3 7 7 0 0 0 21 12.8z" /></svg>
  ),
};

const PAGES = [
  { id: "dashboard", label: "Dashboard" },
  { id: "applications", label: "Applications" },
  { id: "kanban", label: "Kanban" },
  { id: "analytics", label: "Analytics" },
  { id: "calendar", label: "Calendar" },
  { id: "settings", label: "Settings" },
];

const SHORTCUTS = [
  ["Ctrl / Cmd + K", "Open the command palette"],
  ["n", "Add a new application"],
  ["/", "Go to Applications and focus search"],
  ["?", "Show this shortcuts help"],
  ["Alt + 1 … 6", "Jump to Dashboard, Applications, Kanban, Analytics, Calendar, Settings"],
  ["Esc", "Close dialog / palette"],
  ["↑ ↓ + Enter", "Navigate and run a command in the palette"],
];

function resolveTheme(preference) {
  if (preference === "dark" || preference === "light") return preference;
  return window.matchMedia?.("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

/**
 * App shell: sidebar + topbar, theme, toasts, modals, command palette,
 * keyboard shortcuts, import/export and the print report.
 */
function AppShell() {
  const toast = useToast();
  const tracker = useApplications();
  const [page, setPage] = useState("dashboard");
  const [navOpen, setNavOpen] = useState(false);
  const [settings, setSettings] = useState(loadSettings);
  const [effectiveTheme, setEffectiveTheme] = useState(() =>
    document.documentElement.dataset.theme || "light"
  );
  const [formState, setFormState] = useState(null); // { mode: "add" } | { mode: "edit", app }
  const [detailId, setDetailId] = useState(null);
  const [deleteState, setDeleteState] = useState(null); // { apps, onDone }
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [importState, setImportState] = useState(null); // { apps, skipped, filename }
  const fileInputRef = useRef(null);

  /* ---------- settings & theme ---------- */

  const updateSettings = useCallback(
    (patch, message) => {
      setSettings((prev) => {
        const next = normalizeSettings({ ...prev, ...patch });
        saveSettings(next);
        return next;
      });
      if (message) toast.success(message);
    },
    [toast]
  );

  useEffect(() => {
    const apply = () => {
      const theme = resolveTheme(settings.theme);
      document.documentElement.dataset.theme = theme;
      document.documentElement.style.colorScheme = theme;
      setEffectiveTheme(theme);
    };
    apply();
    if (settings.theme !== "system") return undefined;
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    media.addEventListener?.("change", apply);
    return () => media.removeEventListener?.("change", apply);
  }, [settings.theme]);

  const toggleTheme = useCallback(() => {
    const next = effectiveTheme === "dark" ? "light" : "dark";
    updateSettings({ theme: next }, `Switched to ${next} theme.`);
  }, [effectiveTheme, updateSettings]);

  /* ---------- navigation & shared actions ---------- */

  const navigate = useCallback((id) => {
    setPage(id);
    setNavOpen(false);
  }, []);

  const openAdd = useCallback(() => setFormState({ mode: "add" }), []);
  const openEdit = useCallback((app) => setFormState({ mode: "edit", app }), []);
  const openDetail = useCallback((app) => setDetailId(app.id), []);
  const requestDelete = useCallback(
    (apps, onDone) => setDeleteState({ apps, onDone }),
    []
  );

  const markFollowedUp = useCallback(
    (app) => {
      const next = tracker.markFollowedUp(app.id, settings.followUpDays);
      toast.success(`Marked ${app.company} as followed up. Next follow-up ${next}.`);
    },
    [tracker, settings.followUpDays, toast]
  );

  const snooze = useCallback(
    (app) => {
      const next = tracker.snoozeFollowUp(app.id, 3);
      toast.info(`Follow-up for ${app.company} snoozed to ${next}.`);
    },
    [tracker, toast]
  );

  const exportCsvAll = useCallback(() => {
    downloadCsv(tracker.applications);
    toast.success(`Exported ${tracker.applications.length} application(s) to CSV.`);
  }, [tracker.applications, toast]);

  const exportJson = useCallback(() => {
    downloadJson(tracker.applications);
    toast.success(`Exported ${tracker.applications.length} application(s) to JSON.`);
  }, [tracker.applications, toast]);

  const printReport = useCallback(() => window.print(), []);
  const importData = useCallback(() => fileInputRef.current?.click(), []);

  const actions = useMemo(
    () => ({
      navigate, openAdd, openEdit, openDetail, requestDelete,
      markFollowedUp, snooze, exportCsvAll, exportJson, printReport, importData,
      updateSettings, toast,
      openPalette: () => setPaletteOpen(true),
      openShortcuts: () => setShortcutsOpen(true),
    }),
    [navigate, openAdd, openEdit, openDetail, requestDelete, markFollowedUp, snooze,
     exportCsvAll, exportJson, printReport, importData, updateSettings, toast]
  );

  /* ---------- import flow ---------- */

  const handleImportFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = ""; // allow re-selecting the same file later
    if (!file) return;
    try {
      const text = await file.text();
      const isJson = file.name.toLowerCase().endsWith(".json") || text.trim().startsWith("[") || text.trim().startsWith("{");
      const { applications, skipped } = isJson ? jsonToApplications(text) : csvToApplications(text);
      if (applications.length === 0) {
        toast.error(
          `No valid applications found in ${file.name}${skipped ? ` (${skipped} row(s) skipped)` : ""}.`
        );
        return;
      }
      setImportState({ apps: applications, skipped, filename: file.name });
    } catch (error) {
      toast.error(`Could not import ${file.name}: ${error.message}`);
    }
  };

  const confirmImport = (mode) => {
    const count = tracker.importApplications(importState.apps, mode);
    toast.success(
      `Imported ${count} application(s) (${mode === "replace" ? "replaced existing" : "merged"})` +
        (importState.skipped ? `, skipped ${importState.skipped}.` : ".")
    );
    setImportState(null);
  };

  /* ---------- keyboard shortcuts ---------- */

  useEffect(() => {
    const onKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((open) => !open);
        return;
      }
      if (e.altKey && /^[1-6]$/.test(e.key)) {
        e.preventDefault();
        navigate(PAGES[Number(e.key) - 1].id);
        return;
      }
      const target = e.target;
      const typing =
        target instanceof HTMLElement &&
        (target.tagName === "INPUT" || target.tagName === "TEXTAREA" ||
         target.tagName === "SELECT" || target.isContentEditable);
      if (typing || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === "n") {
        e.preventDefault();
        openAdd();
      } else if (e.key === "?") {
        e.preventDefault();
        setShortcutsOpen(true);
      } else if (e.key === "/") {
        e.preventDefault();
        navigate("applications");
        setTimeout(() => document.getElementById("app-search")?.focus(), 60);
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [navigate, openAdd]);

  /* ---------- command palette items ---------- */

  const paletteItems = useMemo(() => {
    const overdueCount = overdueFollowUps(tracker.applications, settings.followUpDays).length;
    return [
      ...PAGES.map((p, i) => ({
        id: `page-${p.id}`,
        group: "Page",
        label: `Go to ${p.label}`,
        hint: `Alt+${i + 1}`,
        run: () => navigate(p.id),
      })),
      { id: "action-add", group: "Action", label: "Add application", hint: "n", run: openAdd },
      { id: "action-export-csv", group: "Action", label: "Export CSV (all)", run: exportCsvAll },
      { id: "action-export-json", group: "Action", label: "Export JSON (all)", run: exportJson },
      { id: "action-import", group: "Action", label: "Import CSV / JSON", run: importData },
      { id: "action-print", group: "Action", label: "Print report", run: printReport },
      {
        id: "action-theme", group: "Action",
        label: `Toggle theme (now ${effectiveTheme})`, run: toggleTheme,
      },
      {
        id: "action-shortcuts", group: "Action", label: "Keyboard shortcuts", hint: "?",
        run: () => setShortcutsOpen(true),
      },
      ...(overdueCount > 0
        ? [{
            id: "action-followups", group: "Action",
            label: `Review ${overdueCount} overdue follow-up(s)`,
            run: () => navigate("calendar"),
          }]
        : []),
      ...tracker.applications.map((a) => ({
        id: `app-${a.id}`,
        group: "Application",
        label: `${a.company} — ${a.role}`,
        hint: STATUS_LABELS[a.status],
        run: () => openDetail(a),
      })),
    ];
  }, [tracker.applications, settings.followUpDays, effectiveTheme, navigate, openAdd,
      exportCsvAll, exportJson, importData, printReport, toggleTheme, openDetail]);

  const detailApp = tracker.applications.find((a) => a.id === detailId) || null;
  const currentLabel = PAGES.find((p) => p.id === page)?.label || "Dashboard";
  const overdueCount = overdueFollowUps(tracker.applications, settings.followUpDays).length;

  return (
    <>
    <div className="shell">
      <aside className={`sidebar${navOpen ? " open" : ""}`}>
        <div className="brand">
          <span className="brand-mark" aria-hidden="true">JT</span>
          <div>
            <strong>Job Tracker</strong>
            <span>Application pipeline</span>
          </div>
        </div>
        <nav className="side-nav" aria-label="Main">
          {PAGES.map((p, i) => (
            <button key={p.id} type="button"
                    className={`side-link${page === p.id ? " active" : ""}`}
                    aria-current={page === p.id ? "page" : undefined}
                    title={`${p.label} (Alt+${i + 1})`}
                    onClick={() => navigate(p.id)}>
              <span className="side-icon">{ICONS[p.id]}</span>
              {p.label}
              {p.id === "applications" && (
                <span className="side-count">{tracker.stats.total}</span>
              )}
              {p.id === "calendar" && overdueCount > 0 && (
                <span className="side-count side-count-alert">{overdueCount}</span>
              )}
            </button>
          ))}
        </nav>
        <button type="button" className="sidebar-profile" onClick={() => navigate("settings")}>
          <span className="avatar" aria-hidden="true">{initialsOf(settings.name)}</span>
          <span className="sidebar-profile-text">
            <strong>{settings.name}</strong>
            <span>{settings.headline}</span>
          </span>
        </button>
        <p className="sidebar-foot">
          React.js frontend · Java REST API · MySQL schema
        </p>
      </aside>

      {navOpen && (
        <button type="button" className="nav-backdrop" aria-label="Close navigation"
                onClick={() => setNavOpen(false)} />
      )}

      <div className="content">
        <header className="topbar">
          <button type="button" className="hamburger" aria-label="Toggle navigation"
                  aria-expanded={navOpen} onClick={() => setNavOpen(!navOpen)}>
            <span /><span /><span />
          </button>
          <div className="topbar-title">
            <strong>{currentLabel}</strong>
            <span>{tracker.stats.total} application(s) tracked</span>
          </div>
          <button type="button" className="palette-trigger" onClick={() => setPaletteOpen(true)}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <circle cx="11" cy="11" r="7" /><path d="M20 20l-3.8-3.8" />
            </svg>
            <span>Search or command</span>
            <kbd>Ctrl K</kbd>
          </button>
          <div className="topbar-actions">
            <span className="badge badge-interview topbar-badge">
              {tracker.analytics.upcoming.length} upcoming interview(s)
            </span>
            <span className="badge badge-offer topbar-badge">
              {tracker.analytics.response.percent}% response rate
            </span>
            <button type="button" className="icon-button" onClick={toggleTheme}
                    aria-label={`Switch to ${effectiveTheme === "dark" ? "light" : "dark"} theme`}
                    title={`Switch to ${effectiveTheme === "dark" ? "light" : "dark"} theme`}>
              <span className="side-icon">
                {effectiveTheme === "dark" ? ICONS.sun : ICONS.moon}
              </span>
            </button>
            <button type="button" className="btn btn-primary btn-small" onClick={openAdd}>
              + Add
            </button>
            <button type="button" className="avatar avatar-button"
                    aria-label={`Profile settings for ${settings.name}`}
                    title={settings.name}
                    onClick={() => navigate("settings")}>
              {initialsOf(settings.name)}
            </button>
          </div>
        </header>

        {page === "dashboard" && (
          <DashboardPage tracker={tracker} settings={settings} actions={actions} />
        )}
        {page === "applications" && <ApplicationsPage tracker={tracker} actions={actions} />}
        {page === "kanban" && <KanbanPage tracker={tracker} actions={actions} />}
        {page === "analytics" && <AnalyticsPage tracker={tracker} actions={actions} />}
        {page === "calendar" && (
          <CalendarPage tracker={tracker} settings={settings} actions={actions} />
        )}
        {page === "settings" && (
          <SettingsPage settings={settings} actions={actions}
                        applicationCount={tracker.stats.total} />
        )}
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept=".csv,.json,text/csv,application/json"
        className="visually-hidden"
        aria-hidden="true"
        tabIndex={-1}
        onChange={handleImportFile}
      />

      {paletteOpen && (
        <CommandPalette items={paletteItems} onClose={() => setPaletteOpen(false)} />
      )}

      {formState && (
        <Modal
          title={formState.mode === "edit" ? `Edit ${formState.app.company}` : "Add application"}
          subtitle={
            formState.mode === "edit"
              ? "Update the details — status changes are added to the timeline."
              : "Track a new application in your pipeline."
          }
          onClose={() => setFormState(null)}
          size="lg"
        >
          <ApplicationForm
            key={formState.mode === "edit" ? formState.app.id : "new"}
            initial={formState.mode === "edit" ? formState.app : null}
            followUpDays={settings.followUpDays}
            existingTags={tracker.allTags}
            onCancel={() => setFormState(null)}
            onSubmit={(data) => {
              if (formState.mode === "edit") {
                tracker.updateApplication(formState.app.id, data);
                toast.success(`Saved changes to ${data.company}.`);
              } else {
                tracker.addApplication(data, settings.followUpDays);
                toast.success(`Added ${data.company} — ${data.role}.`);
              }
              setFormState(null);
            }}
          />
        </Modal>
      )}

      {detailApp && (
        <Modal
          title={detailApp.company}
          subtitle={`${detailApp.role}${detailApp.location ? ` · ${detailApp.location}` : ""}`}
          onClose={() => setDetailId(null)}
          size="lg"
        >
          <ApplicationDetail
            application={detailApp}
            followUpDays={settings.followUpDays}
            onEdit={(app) => { setDetailId(null); openEdit(app); }}
            onDelete={(app) => requestDelete([app], () => setDetailId(null))}
            onStatusChange={(app, status) => {
              tracker.moveApplication(app.id, status);
              toast.success(`${app.company} moved to ${STATUS_LABELS[status]}.`);
            }}
            onAddNote={(id, text) => {
              tracker.addNote(id, text);
              toast.success("Note added to the timeline.");
            }}
            onMarkFollowedUp={markFollowedUp}
            onSnooze={snooze}
          />
        </Modal>
      )}

      {deleteState && (
        <Modal
          title={deleteState.apps.length === 1
            ? `Delete ${deleteState.apps[0].company}?`
            : `Delete ${deleteState.apps.length} applications?`}
          subtitle="This cannot be undone."
          onClose={() => setDeleteState(null)}
          footer={
            <>
              <button type="button" className="btn btn-ghost" onClick={() => setDeleteState(null)}>
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-danger-solid"
                data-autofocus
                onClick={() => {
                  tracker.deleteMany(deleteState.apps.map((a) => a.id));
                  toast.success(
                    deleteState.apps.length === 1
                      ? `Deleted ${deleteState.apps[0].company}.`
                      : `Deleted ${deleteState.apps.length} applications.`
                  );
                  deleteState.onDone?.();
                  setDeleteState(null);
                }}
              >
                Delete
              </button>
            </>
          }
        >
          <p>
            {deleteState.apps.length === 1
              ? `The application for ${deleteState.apps[0].role} at ${deleteState.apps[0].company}, including its timeline, will be permanently removed.`
              : `These applications will be permanently removed: ${deleteState.apps
                  .slice(0, 5).map((a) => a.company).join(", ")}${deleteState.apps.length > 5 ? "..." : ""}`}
          </p>
        </Modal>
      )}

      {importState && (
        <Modal
          title="Import applications"
          subtitle={importState.filename}
          onClose={() => setImportState(null)}
          footer={
            <>
              <button type="button" className="btn btn-ghost" onClick={() => setImportState(null)}>
                Cancel
              </button>
              <button type="button" className="btn btn-danger-solid"
                      onClick={() => confirmImport("replace")}>
                Replace all
              </button>
              <button type="button" className="btn btn-primary" data-autofocus
                      onClick={() => confirmImport("merge")}>
                Merge (recommended)
              </button>
            </>
          }
        >
          <p>
            Found <strong>{importState.apps.length}</strong> valid application(s)
            {importState.skipped > 0 &&
              <> and skipped <strong>{importState.skipped}</strong> row(s) without a company or role</>}
            .
          </p>
          <p className="muted">
            <strong>Merge</strong> adds them to your current {tracker.stats.total} application(s)
            with fresh ids. <strong>Replace</strong> deletes everything currently tracked first.
          </p>
          <ul className="import-preview">
            {importState.apps.slice(0, 5).map((a, i) => (
              <li key={i}>{a.company} — {a.role} ({STATUS_LABELS[a.status]})</li>
            ))}
            {importState.apps.length > 5 && <li>...and {importState.apps.length - 5} more</li>}
          </ul>
        </Modal>
      )}

      {shortcutsOpen && (
        <Modal title="Keyboard shortcuts" onClose={() => setShortcutsOpen(false)}>
          <ul className="shortcut-list">
            {SHORTCUTS.map(([keys, description]) => (
              <li key={keys}>
                <kbd>{keys}</kbd>
                <span>{description}</span>
              </li>
            ))}
          </ul>
          <p className="muted">
            Single-key shortcuts pause while you are typing in a form field.
          </p>
        </Modal>
      )}

    </div>

    {/* Outside .shell so print CSS can hide the app and show only the report. */}
    <PrintReport applications={tracker.applications} settings={settings} stats={tracker.stats} />
    </>
  );
}

export default function App() {
  return (
    <ToastProvider>
      <AppShell />
    </ToastProvider>
  );
}
