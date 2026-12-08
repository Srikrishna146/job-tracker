import { useEffect, useState } from "react";
import { initialsOf } from "../storage.js";

const THEME_OPTIONS = [
  { value: "system", label: "System" },
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
];

/**
 * Profile & settings: name, headline, target role, weekly target,
 * follow-up interval and theme. Persisted to localStorage (separate key).
 */
export default function SettingsPage({ settings, actions, applicationCount }) {
  const [form, setForm] = useState(settings);

  // Reflect theme / weekly-target changes made elsewhere (topbar toggle,
  // dashboard goal) without clobbering unsaved text edits.
  useEffect(() => {
    setForm((f) => ({ ...f, theme: settings.theme, weeklyTarget: settings.weeklyTarget }));
  }, [settings.theme, settings.weeklyTarget]);

  const set = (field) => (e) => setForm({ ...form, [field]: e.target.value });

  const handleSubmit = (e) => {
    e.preventDefault();
    actions.updateSettings(
      {
        name: form.name.trim() || settings.name,
        headline: form.headline,
        targetRole: form.targetRole,
        weeklyTarget: Number(form.weeklyTarget),
        followUpDays: Number(form.followUpDays),
        theme: form.theme,
      },
      "Settings saved."
    );
  };

  return (
    <main className="page page-anim">
      <div className="page-heading">
        <div>
          <h2>Profile &amp; settings</h2>
          <p className="muted">Your details, goals and preferences — saved on this device.</p>
        </div>
      </div>

      <div className="settings-grid">
        <form className="card settings-form" onSubmit={handleSubmit}>
          <div className="profile-preview">
            <span className="avatar avatar-large" aria-hidden="true">
              {initialsOf(form.name)}
            </span>
            <div>
              <strong>{form.name || "Your name"}</strong>
              <span>{form.headline || "Your headline"}</span>
            </div>
          </div>

          <div className="form-grid">
            <label>Full name
              <input value={form.name} onChange={set("name")} placeholder="e.g. Srikrishna Mummadi" />
            </label>
            <label>Target role
              <input value={form.targetRole} onChange={set("targetRole")}
                     placeholder="e.g. React.js / Java Developer" />
            </label>
            <label className="form-wide">Headline
              <input value={form.headline} onChange={set("headline")}
                     placeholder="e.g. MCA 2026 · React.js / Java Developer" />
            </label>
            <label>Weekly application target
              <input type="number" min="1" max="100" value={form.weeklyTarget}
                     onChange={set("weeklyTarget")} />
            </label>
            <label>Follow-up interval (days)
              <input type="number" min="1" max="60" value={form.followUpDays}
                     onChange={set("followUpDays")} />
            </label>
          </div>

          <div className="field">
            <span className="field-label">Theme</span>
            <div className="segmented" role="group" aria-label="Theme preference">
              {THEME_OPTIONS.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  className={form.theme === option.value ? "active" : ""}
                  aria-pressed={form.theme === option.value}
                  onClick={() => {
                    setForm({ ...form, theme: option.value });
                    actions.updateSettings({ theme: option.value });
                  }}
                >
                  {option.label}
                </button>
              ))}
            </div>
            <p className="muted">Applies immediately. &ldquo;System&rdquo; follows your device.</p>
          </div>

          <div className="form-actions">
            <button type="submit" className="btn btn-primary">Save settings</button>
          </div>
        </form>

        <div className="settings-side">
          <article className="card">
            <h3>Your data</h3>
            <p className="muted">
              {applicationCount} application(s) stored locally in your browser.
              Export a backup or import from CSV/JSON (merge or replace).
            </p>
            <div className="settings-actions">
              <button type="button" className="btn btn-secondary" onClick={actions.exportCsvAll}>
                Export CSV
              </button>
              <button type="button" className="btn btn-secondary" onClick={actions.exportJson}>
                Export JSON
              </button>
              <button type="button" className="btn btn-ghost" onClick={actions.importData}>
                Import data
              </button>
              <button type="button" className="btn btn-ghost" onClick={actions.printReport}>
                Print report
              </button>
            </div>
          </article>

          <article className="card">
            <h3>Keyboard shortcuts</h3>
            <p className="muted">
              Fly around the tracker without the mouse — command palette,
              quick add, page jumps and more.
            </p>
            <button type="button" className="btn btn-ghost" onClick={actions.openShortcuts}>
              View shortcuts <kbd>?</kbd>
            </button>
          </article>
        </div>
      </div>
    </main>
  );
}
