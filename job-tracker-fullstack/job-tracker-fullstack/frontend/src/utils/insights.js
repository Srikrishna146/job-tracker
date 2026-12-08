import { isDateKey, todayKey, addDaysToKey } from "../storage.js";
import { daysUntil } from "./analytics.js";

/**
 * Smart-insight helpers. Pure functions over the applications array so they
 * can be unit-tested in Node; `now` is injectable everywhere it matters.
 */

const WEEKDAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

function parseKey(dateKey) {
  const [y, m, d] = dateKey.split("-").map(Number);
  return new Date(y, m - 1, d);
}

/**
 * Conversion funnel based on current status:
 * Applied (everyone) -> Assessment -> Interview -> Offer.
 * Rejected applications only count in the first stage because we do not know
 * how far they got before the rejection.
 */
export function conversionFunnel(applications) {
  const reached = {
    Applied: applications.length,
    Assessment: applications.filter((a) =>
      ["ASSESSMENT", "INTERVIEW", "OFFER"].includes(a.status)
    ).length,
    Interview: applications.filter((a) => ["INTERVIEW", "OFFER"].includes(a.status)).length,
    Offer: applications.filter((a) => a.status === "OFFER").length,
  };
  const stages = Object.keys(reached);
  return stages.map((stage, i) => {
    const count = reached[stage];
    const prev = i === 0 ? null : reached[stages[i - 1]];
    return {
      stage,
      count,
      conversionFromPrev: prev === null || prev === 0 ? null : Math.round((count / prev) * 100),
      conversionFromStart:
        reached.Applied === 0 ? 0 : Math.round((count / reached.Applied) * 100),
    };
  });
}

/**
 * Weekday (of appliedDate) with the highest response rate.
 * Returns null ("not enough data") unless there are at least 5 dated
 * applications overall and at least 2 on the winning day.
 */
export function bestResponseDay(applications) {
  const dated = applications.filter((a) => isDateKey(a.appliedDate));
  if (dated.length < 5) return null;
  const byDay = WEEKDAY_NAMES.map((day) => ({ day, total: 0, responded: 0, rate: 0 }));
  for (const a of dated) {
    const bucket = byDay[parseKey(a.appliedDate).getDay()];
    bucket.total += 1;
    if (a.status !== "APPLIED") bucket.responded += 1;
  }
  const candidates = byDay
    .filter((b) => b.total >= 2)
    .map((b) => ({ ...b, rate: Math.round((b.responded / b.total) * 100) }))
    .sort((a, b) => b.rate - a.rate || b.total - a.total);
  return candidates.length ? candidates[0] : null;
}

/** Most common location (case-insensitive), or null when none is recorded. */
export function topLocation(applications) {
  const counts = new Map();
  for (const a of applications) {
    const location = String(a.location || "").trim();
    if (!location) continue;
    const key = location.toLowerCase();
    const entry = counts.get(key) || { location, count: 0 };
    entry.count += 1;
    counts.set(key, entry);
  }
  if (counts.size === 0) return null;
  return [...counts.values()].sort((a, b) => b.count - a.count)[0];
}

/** Still-open applications with no movement for more than `days` days. */
export function staleApplications(applications, days = 14, now = new Date()) {
  return applications
    .filter(
      (a) =>
        ["APPLIED", "ASSESSMENT"].includes(a.status) &&
        isDateKey(a.appliedDate) &&
        daysUntil(a.appliedDate, now) < -days
    )
    .sort((a, b) => a.appliedDate.localeCompare(b.appliedDate));
}

/** Monday (local) of the week containing `date`, as a YYYY-MM-DD key. */
export function weekStartKey(now = new Date()) {
  const date = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const offset = (date.getDay() + 6) % 7; // Monday = 0
  date.setDate(date.getDate() - offset);
  return todayKey(date);
}

/**
 * Weekly application goal: applications applied in the current Mon-Sun week
 * versus the target, plus a consecutive-day application streak.
 */
export function weeklyProgress(applications, target = 10, now = new Date()) {
  const start = weekStartKey(now);
  const end = addDaysToKey(start, 6);
  const count = applications.filter(
    (a) => isDateKey(a.appliedDate) && a.appliedDate >= start && a.appliedDate <= end
  ).length;
  const safeTarget = Math.max(1, Math.round(Number(target) || 1));

  // Streak: consecutive days with >= 1 application, ending today or yesterday.
  const appliedDays = new Set(
    applications.filter((a) => isDateKey(a.appliedDate)).map((a) => a.appliedDate)
  );
  let cursor = todayKey(now);
  if (!appliedDays.has(cursor)) cursor = addDaysToKey(cursor, -1);
  let streak = 0;
  while (appliedDays.has(cursor)) {
    streak += 1;
    cursor = addDaysToKey(cursor, -1);
  }

  return {
    count,
    target: safeTarget,
    percent: Math.min(100, Math.round((count / safeTarget) * 100)),
    remaining: Math.max(0, safeTarget - count),
    weekStart: start,
    weekEnd: end,
    streak,
  };
}

/**
 * Overdue follow-ups:
 *  - followUpDate is before today, or
 *  - still APPLIED, no followUpDate, and applied more than `followUpDays` ago.
 * Offer/Rejected are excluded (nothing left to chase).
 * Sorted most-overdue first.
 */
export function overdueFollowUps(applications, followUpDays = 7, now = new Date()) {
  const today = todayKey(now);
  const results = [];
  for (const a of applications) {
    if (["OFFER", "REJECTED"].includes(a.status)) continue;
    if (isDateKey(a.followUpDate) && a.followUpDate < today) {
      results.push({
        application: a,
        dueDate: a.followUpDate,
        daysOverdue: -daysUntil(a.followUpDate, now),
        reason: "Follow-up date passed",
      });
    } else if (
      !a.followUpDate &&
      a.status === "APPLIED" &&
      isDateKey(a.appliedDate) &&
      daysUntil(a.appliedDate, now) < -followUpDays
    ) {
      const dueDate = addDaysToKey(a.appliedDate, followUpDays);
      results.push({
        application: a,
        dueDate,
        daysOverdue: -daysUntil(dueDate, now),
        reason: `No response in ${followUpDays}+ days`,
      });
    }
  }
  return results.sort((x, y) => y.daysOverdue - x.daysOverdue);
}
