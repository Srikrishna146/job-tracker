import { STATUSES } from "../storage.js";

/** Pure analytics helpers (no chart library) — also easy to unit-test in Node. */

export function countsByStatus(applications) {
  const counts = Object.fromEntries(STATUSES.map((s) => [s, 0]));
  for (const a of applications) {
    if (a.status in counts) counts[a.status] += 1;
  }
  return counts;
}

/**
 * Response rate = share of applications that moved beyond "Applied"
 * (assessment, interview, offer or rejection all mean the employer responded).
 */
export function responseRate(applications) {
  if (applications.length === 0) return { responded: 0, total: 0, percent: 0 };
  const responded = applications.filter((a) => a.status !== "APPLIED").length;
  return {
    responded,
    total: applications.length,
    percent: Math.round((responded / applications.length) * 100),
  };
}

const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun",
                     "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/**
 * Applications per month for the last `months` months (oldest first),
 * including zero-count months so the bar chart has a stable axis.
 * `now` is injectable for testing.
 */
export function applicationsByMonth(applications, months = 6, now = new Date()) {
  const buckets = [];
  for (let i = months - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    buckets.push({ key, label: `${MONTH_NAMES[d.getMonth()]} ${String(d.getFullYear()).slice(2)}`, count: 0 });
  }
  const byKey = Object.fromEntries(buckets.map((b) => [b.key, b]));
  for (const a of applications) {
    const key = (a.appliedDate || "").slice(0, 7); // "YYYY-MM"
    if (byKey[key]) byKey[key].count += 1;
  }
  return buckets;
}

/** Local YYYY-MM-DD for a Date (avoids UTC off-by-one from toISOString). */
export function toDateKey(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

/** Applications with an interview date today or later, soonest first. */
export function upcomingInterviews(applications, now = new Date()) {
  const today = toDateKey(now);
  return applications
    .filter((a) => a.interviewDate && a.interviewDate >= today)
    .sort((a, b) => a.interviewDate.localeCompare(b.interviewDate));
}

/** Whole days from today until a YYYY-MM-DD date (negative = past). */
export function daysUntil(dateKey, now = new Date()) {
  const [y, m, d] = dateKey.split("-").map(Number);
  const target = new Date(y, m - 1, d);
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((target - today) / 86400000);
}
