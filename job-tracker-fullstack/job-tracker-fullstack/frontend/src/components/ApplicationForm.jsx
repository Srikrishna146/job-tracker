import { useState } from "react";
import {
  STATUSES, STATUS_LABELS, normalizeTags, todayKey, addDaysToKey, isDateKey,
} from "../storage.js";
import { TagChip } from "./EmptyState.jsx";

/**
 * Add / edit application form (rendered inside a Modal).
 * Includes a tag editor and a follow-up date with an auto-suggestion
 * (applied date + the configured follow-up interval).
 */
export default function ApplicationForm({
  initial, onSubmit, onCancel, followUpDays = 7, existingTags = [],
}) {
  const isNew = !initial;
  const [form, setForm] = useState(() => {
    const appliedDate = initial?.appliedDate || (isNew ? todayKey() : "");
    return {
      company: "", role: "", location: "", status: "APPLIED",
      interviewDate: "", notes: "", tags: [],
      ...initial,
      appliedDate,
      followUpDate:
        initial?.followUpDate || (isNew && appliedDate ? addDaysToKey(appliedDate, followUpDays) : ""),
    };
  });
  const [tagDraft, setTagDraft] = useState("");
  const set = (field) => (e) => setForm({ ...form, [field]: e.target.value });

  const suggestedFollowUp = isDateKey(form.appliedDate)
    ? addDaysToKey(form.appliedDate, followUpDays)
    : "";

  const addTag = (raw) => {
    const tags = normalizeTags([...form.tags, ...String(raw).split(",")]);
    setForm({ ...form, tags });
    setTagDraft("");
  };

  const onTagKeyDown = (e) => {
    if ((e.key === "Enter" || e.key === ",") && tagDraft.trim()) {
      e.preventDefault();
      addTag(tagDraft);
    } else if (e.key === "Backspace" && !tagDraft && form.tags.length) {
      setForm({ ...form, tags: form.tags.slice(0, -1) });
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!form.company.trim() || !form.role.trim()) return;
    const tags = tagDraft.trim() ? normalizeTags([...form.tags, tagDraft]) : form.tags;
    const { id, timeline, ...data } = form;
    onSubmit({ ...data, tags });
  };

  return (
    <form className="app-form" onSubmit={handleSubmit}>
      <div className="form-grid">
        <label>Company *
          <input data-autofocus placeholder="e.g. Zoho" value={form.company}
                 onChange={set("company")} required />
        </label>
        <label>Role *
          <input placeholder="e.g. Software Developer" value={form.role}
                 onChange={set("role")} required />
        </label>
        <label>Location
          <input placeholder="e.g. Bengaluru" value={form.location} onChange={set("location")} />
        </label>
        <label>Status
          <select value={form.status} onChange={set("status")}>
            {STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABELS[s]}</option>)}
          </select>
        </label>
        <label>Date applied
          <input type="date" value={form.appliedDate} onChange={set("appliedDate")} />
        </label>
        <label>Interview date
          <input type="date" value={form.interviewDate} onChange={set("interviewDate")} />
        </label>
        <label>Follow-up date
          <input type="date" value={form.followUpDate} onChange={set("followUpDate")} />
          {suggestedFollowUp && form.followUpDate !== suggestedFollowUp && (
            <button type="button" className="link-button"
                    onClick={() => setForm({ ...form, followUpDate: suggestedFollowUp })}>
              Use suggested: {suggestedFollowUp} (applied + {followUpDays} days)
            </button>
          )}
        </label>
        <div className="field">
          <span className="field-label" id="tags-label">Tags</span>
          <div className="tag-editor" aria-labelledby="tags-label">
            {form.tags.map((tag) => (
              <TagChip key={tag.toLowerCase()} tag={tag}
                       onRemove={(t) => setForm({ ...form, tags: form.tags.filter((x) => x !== t) })} />
            ))}
            <input
              className="tag-input"
              list="existing-tags"
              placeholder={form.tags.length ? "Add tag..." : "e.g. React.js, referral — Enter to add"}
              value={tagDraft}
              onChange={(e) => setTagDraft(e.target.value)}
              onKeyDown={onTagKeyDown}
              onBlur={() => tagDraft.trim() && addTag(tagDraft)}
              aria-label="Add a tag"
            />
            <datalist id="existing-tags">
              {existingTags.map((tag) => <option key={tag} value={tag} />)}
            </datalist>
          </div>
        </div>
        <label className="form-wide">Notes
          <textarea rows={3} placeholder="Referral, job link, follow-up notes..."
                    value={form.notes} onChange={set("notes")} />
        </label>
      </div>
      <div className="form-actions">
        <button type="submit" className="btn btn-primary">
          {initial ? "Save changes" : "Add application"}
        </button>
        {onCancel && (
          <button type="button" className="btn btn-ghost" onClick={onCancel}>Cancel</button>
        )}
      </div>
    </form>
  );
}
