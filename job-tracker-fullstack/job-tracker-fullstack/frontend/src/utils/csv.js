import { STATUS_LABELS, STATUSES, normalize, isDateKey } from "../storage.js";

const COLUMNS = [
  ["Company", (a) => a.company],
  ["Role", (a) => a.role],
  ["Location", (a) => a.location],
  ["Status", (a) => STATUS_LABELS[a.status] || a.status],
  ["Applied Date", (a) => a.appliedDate],
  ["Interview Date", (a) => a.interviewDate],
  ["Follow-up Date", (a) => a.followUpDate || ""],
  ["Tags", (a) => (a.tags || []).join("; ")],
  ["Notes", (a) => a.notes],
];

/** RFC 4180 escaping: quote fields containing commas, quotes or newlines. */
function escapeCell(value) {
  const text = String(value ?? "");
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function applicationsToCsv(applications) {
  const header = COLUMNS.map(([name]) => escapeCell(name)).join(",");
  const rows = applications.map((a) =>
    COLUMNS.map(([, get]) => escapeCell(get(a))).join(",")
  );
  return [header, ...rows].join("\r\n");
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

/** Trigger a browser download of the given applications as a CSV file. */
export function downloadCsv(applications, filename = "job-applications.csv") {
  // BOM so Excel opens UTF-8 correctly.
  downloadBlob(
    new Blob(["\uFEFF" + applicationsToCsv(applications)], {
      type: "text/csv;charset=utf-8",
    }),
    filename
  );
}

/** Trigger a browser download of all applications as JSON (full fidelity). */
export function downloadJson(applications, filename = "job-applications.json") {
  downloadBlob(
    new Blob([JSON.stringify(applications, null, 2)], { type: "application/json" }),
    filename
  );
}

/* ---------------- import parsing ---------------- */

/**
 * Minimal RFC 4180 CSV parser: handles quoted fields, embedded commas,
 * quotes ("") and newlines, CRLF, and a leading BOM.
 * Returns an array of rows, each an array of strings.
 */
export function parseCsv(text) {
  const source = String(text || "").replace(/^\uFEFF/, "");
  const rows = [];
  let row = [];
  let field = "";
  let inQuotes = false;
  for (let i = 0; i < source.length; i++) {
    const ch = source[i];
    if (inQuotes) {
      if (ch === '"') {
        if (source[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(field);
      field = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && source[i + 1] === "\n") i++;
      row.push(field);
      field = "";
      rows.push(row);
      row = [];
    } else {
      field += ch;
    }
  }
  if (field !== "" || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => r.some((cell) => cell.trim() !== ""));
}

const HEADER_ALIASES = {
  company: ["company", "employer", "organisation", "organization"],
  role: ["role", "title", "job title", "position", "jobtitle"],
  location: ["location", "city", "place"],
  status: ["status", "stage"],
  appliedDate: ["applied date", "date applied", "applieddate", "applied", "application date"],
  interviewDate: ["interview date", "interviewdate", "interview"],
  followUpDate: ["follow up date", "followupdate", "follow up", "followup"],
  tags: ["tags", "tag", "labels", "label"],
  notes: ["notes", "note", "comments", "comment"],
};

function headerField(header) {
  const key = String(header || "").trim().toLowerCase().replace(/[_-]+/g, " ").replace(/\s+/g, " ");
  const compact = key.replace(/ /g, "");
  for (const [field, aliases] of Object.entries(HEADER_ALIASES)) {
    if (aliases.includes(key) || aliases.includes(compact)) return field;
  }
  return null;
}

/** Accept YYYY-MM-DD, DD/MM/YYYY (also - or . separated) and "8 Dec 2026". */
export function parseImportDate(value) {
  const text = String(value || "").trim();
  if (!text) return "";
  if (isDateKey(text)) return text;
  const slash = text.match(/^(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{4})$/);
  if (slash) {
    let [, first, second, year] = slash.map(Number);
    // Day-first (India); swap only when the first part cannot be a day.
    if (first <= 12 && second > 12) [first, second] = [second, first];
    if (first >= 1 && first <= 31 && second >= 1 && second <= 12) {
      return `${year}-${String(second).padStart(2, "0")}-${String(first).padStart(2, "0")}`;
    }
    return "";
  }
  const parsed = new Date(text);
  if (!Number.isNaN(parsed.getTime())) {
    return `${parsed.getFullYear()}-${String(parsed.getMonth() + 1).padStart(2, "0")}-${String(
      parsed.getDate()
    ).padStart(2, "0")}`;
  }
  return "";
}

function parseImportStatus(value) {
  const text = String(value || "").trim().toUpperCase();
  if (STATUSES.includes(text)) return text;
  const byLabel = Object.entries(STATUS_LABELS).find(
    ([, label]) => label.toUpperCase() === text
  );
  return byLabel ? byLabel[0] : "APPLIED";
}

/**
 * Turn CSV text into normalized applications.
 * Rows without a company or role are skipped and counted.
 */
export function csvToApplications(text) {
  const rows = parseCsv(text);
  if (rows.length < 2) return { applications: [], skipped: 0 };
  const fields = rows[0].map(headerField);
  const applications = [];
  let skipped = 0;
  for (const row of rows.slice(1)) {
    const raw = {};
    fields.forEach((field, i) => {
      if (field) raw[field] = (row[i] || "").trim();
    });
    if (!raw.company || !raw.role) {
      skipped++;
      continue;
    }
    applications.push(
      normalize({
        ...raw,
        status: parseImportStatus(raw.status),
        appliedDate: parseImportDate(raw.appliedDate),
        interviewDate: parseImportDate(raw.interviewDate),
        followUpDate: parseImportDate(raw.followUpDate),
      })
    );
  }
  return { applications, skipped };
}

/**
 * Turn JSON text (an array, or { applications: [...] }) into normalized
 * applications. Entries without a company or role are skipped and counted.
 */
export function jsonToApplications(text) {
  const parsed = JSON.parse(text); // throws on invalid JSON — caller reports it
  const list = Array.isArray(parsed) ? parsed : parsed?.applications;
  if (!Array.isArray(list)) throw new Error("JSON must be an array of applications.");
  const applications = [];
  let skipped = 0;
  for (const item of list) {
    if (!item || !String(item.company || "").trim() || !String(item.role || "").trim()) {
      skipped++;
      continue;
    }
    applications.push(
      normalize({
        ...item,
        status: parseImportStatus(item.status),
        appliedDate: parseImportDate(item.appliedDate),
        interviewDate: parseImportDate(item.interviewDate),
        followUpDate: parseImportDate(item.followUpDate),
      })
    );
  }
  return { applications, skipped };
}
