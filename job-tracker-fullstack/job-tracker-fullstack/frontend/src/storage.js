export const STATUSES = ["APPLIED", "ASSESSMENT", "INTERVIEW", "OFFER", "REJECTED"];

export const STATUS_LABELS = {
  APPLIED: "Applied",
  ASSESSMENT: "Assessment",
  INTERVIEW: "Interview",
  OFFER: "Offer",
  REJECTED: "Rejected",
};

/** One colour per status, shared by badges, charts and the Kanban board. */
export const STATUS_COLORS = {
  APPLIED: "#2563eb",
  ASSESSMENT: "#d97706",
  INTERVIEW: "#7c3aed",
  OFFER: "#16a34a",
  REJECTED: "#dc2626",
};

const STORAGE_KEY = "job-tracker-applications";
export const SETTINGS_KEY = "job-tracker-settings";

/* ---------- small date helpers (local time, YYYY-MM-DD keys) ---------- */

export function todayKey(now = new Date()) {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(
    now.getDate()
  ).padStart(2, "0")}`;
}

export function isDateKey(value) {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value);
}

/** Add `days` to a YYYY-MM-DD key, returning a new YYYY-MM-DD key. */
export function addDaysToKey(dateKey, days) {
  if (!isDateKey(dateKey)) return "";
  const [y, m, d] = dateKey.split("-").map(Number);
  return todayKey(new Date(y, m - 1, d + days));
}

/* ---------- tags ---------- */

const TAG_PALETTE = [
  "#2563eb", "#7c3aed", "#db2777", "#d97706", "#16a34a",
  "#0891b2", "#dc2626", "#4f46e5", "#0d9488", "#9333ea",
];

/** Deterministic colour for a tag label (same tag = same colour everywhere). */
export function tagColor(tag) {
  const text = String(tag || "").trim().toLowerCase();
  let hash = 0;
  for (let i = 0; i < text.length; i++) hash = (hash * 31 + text.charCodeAt(i)) >>> 0;
  return TAG_PALETTE[hash % TAG_PALETTE.length];
}

/** Clean a tags value (array or delimited string) into unique trimmed labels. */
export function normalizeTags(tags) {
  const list = Array.isArray(tags)
    ? tags
    : typeof tags === "string"
      ? tags.split(/[;|,]/)
      : [];
  const seen = new Set();
  const result = [];
  for (const raw of list) {
    const tag = String(raw || "").trim().replace(/\s+/g, " ");
    const key = tag.toLowerCase();
    if (tag && !seen.has(key)) {
      seen.add(key);
      result.push(tag);
    }
  }
  return result;
}

/* ---------- timeline ---------- */

export const TIMELINE_TYPES = ["created", "status", "note", "followup"];

let timelineCounter = 0;
export function makeTimelineEntry(type, text, at = todayKey()) {
  timelineCounter += 1;
  return {
    id: `t-${Date.now()}-${timelineCounter}-${Math.random().toString(36).slice(2, 7)}`,
    at: isDateKey(at) ? at : todayKey(),
    type: TIMELINE_TYPES.includes(type) ? type : "note",
    text: String(text || ""),
  };
}

function normalizeTimeline(timeline, fallbackDate, status) {
  const entries = Array.isArray(timeline)
    ? timeline
        .filter((e) => e && typeof e === "object" && String(e.text || "").trim())
        .map((e, i) => ({
          id: e.id || `t-legacy-${i}`,
          at: isDateKey(e.at) ? e.at : isDateKey(fallbackDate) ? fallbackDate : todayKey(),
          type: TIMELINE_TYPES.includes(e.type) ? e.type : "note",
          text: String(e.text),
        }))
    : [];
  if (entries.length === 0) {
    // Old data (pre-timeline) gets a synthesized creation entry so the
    // detail view always has a history to show.
    entries.push(
      makeTimelineEntry(
        "created",
        `Application created (${STATUS_LABELS[status] || status})`,
        isDateKey(fallbackDate) ? fallbackDate : todayKey()
      )
    );
  }
  return entries.sort((a, b) => a.at.localeCompare(b.at));
}

/* ---------- applications ---------- */

const SEED = [
  {
    id: 1, company: "Infosys", role: "Specialist Programmer (Trainee)",
    location: "Hyderabad", status: "APPLIED", appliedDate: "2026-12-08",
    interviewDate: "", notes: "Via Naukri", tags: ["React.js", "Java"],
    followUpDate: "2026-12-15",
    timeline: [makeTimelineEntry("created", "Application created (Applied)", "2026-12-08")],
  },
  {
    id: 2, company: "Honeywell", role: "Software Engineer I",
    location: "Bengaluru", status: "APPLIED", appliedDate: "2026-12-08",
    interviewDate: "", notes: "Hybrid", tags: ["React.js"],
    followUpDate: "2026-12-15",
    timeline: [makeTimelineEntry("created", "Application created (Applied)", "2026-12-08")],
  },
  {
    id: 3, company: "CloudKaptan", role: "Software Development Apprentice",
    location: "Kolkata", status: "ASSESSMENT", appliedDate: "2026-12-08",
    interviewDate: "", notes: "Aptitude test expected", tags: ["Java"],
    followUpDate: "2026-12-15",
    timeline: [
      makeTimelineEntry("created", "Application created (Applied)", "2026-12-08"),
      makeTimelineEntry("status", "Moved to Assessment", "2026-12-08"),
    ],
  },
];

/**
 * Fill in fields added in later versions (tags, followUpDate, timeline, ...)
 * so old localStorage data and imported rows keep working.
 */
export function normalize(app) {
  const source = app && typeof app === "object" ? app : {};
  const status = STATUSES.includes(source.status) ? source.status : "APPLIED";
  const appliedDate = isDateKey(source.appliedDate) ? source.appliedDate : "";
  return {
    id: source.id ?? Date.now(),
    company: String(source.company || "").trim(),
    role: String(source.role || "").trim(),
    location: String(source.location || "").trim(),
    status,
    appliedDate,
    interviewDate: isDateKey(source.interviewDate) ? source.interviewDate : "",
    notes: String(source.notes || ""),
    tags: normalizeTags(source.tags),
    followUpDate: isDateKey(source.followUpDate) ? source.followUpDate : "",
    timeline: normalizeTimeline(source.timeline, appliedDate, status),
  };
}

export function loadApplications() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : SEED;
    return Array.isArray(parsed) ? parsed.map(normalize) : SEED.map(normalize);
  } catch {
    return SEED.map(normalize);
  }
}

export function saveApplications(applications) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(applications));
  } catch {
    /* storage full / unavailable — keep the in-memory state */
  }
}

/* ---------- profile & settings ---------- */

export const DEFAULT_SETTINGS = {
  name: "Srikrishna Mummadi",
  headline: "MCA 2026 · React.js / Java Developer",
  targetRole: "React.js / Java Developer",
  weeklyTarget: 10,
  followUpDays: 7,
  theme: "system", // "system" | "light" | "dark"
};

function clampInt(value, fallback, min, max) {
  const n = Math.round(Number(value));
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
}

export function normalizeSettings(raw) {
  const source = raw && typeof raw === "object" ? raw : {};
  return {
    name: String(source.name || "").trim() || DEFAULT_SETTINGS.name,
    headline: String(source.headline ?? DEFAULT_SETTINGS.headline),
    targetRole: String(source.targetRole ?? DEFAULT_SETTINGS.targetRole),
    weeklyTarget: clampInt(source.weeklyTarget, DEFAULT_SETTINGS.weeklyTarget, 1, 100),
    followUpDays: clampInt(source.followUpDays, DEFAULT_SETTINGS.followUpDays, 1, 60),
    theme: ["system", "light", "dark"].includes(source.theme) ? source.theme : "system",
  };
}

export function loadSettings() {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    return normalizeSettings(raw ? JSON.parse(raw) : null);
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings) {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(normalizeSettings(settings)));
  } catch {
    /* ignore */
  }
}

/** "Srikrishna Mummadi" -> "SM" for the avatar. */
export function initialsOf(name) {
  const parts = String(name || "").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  return (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase();
}
