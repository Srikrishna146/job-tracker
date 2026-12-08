# Job Application Tracker — Professional SaaS Edition

A full-stack portfolio project by **Srikrishna Mummadi** (MCA 2026) to track job
applications through their stages: Applied → Assessment → Interview → Offer / Rejected.
Upgraded to a professional SaaS-style product: premium UI, dark mode, command
palette, goals, smart insights, follow-up reminders, and full data import/export.

> Honest note: this is a learning/portfolio project built to practice React.js, Java
> and MySQL. The frontend persists to `localStorage`; the backend uses an in-memory
> store and `db/schema.sql` contains the MySQL schema the API is designed to use
> for persistent storage. No UI/chart/icon libraries — everything is hand-rolled.

## Professional features

- **Premium UI** — gradient brand/hero/primary buttons, glass cards with
  `backdrop-filter`, ambient gradient wash, refined typography/spacing,
  micro-animations (page transitions, card hover lift, modal/toast/palette
  animations, animated progress ring), polished empty states, loading skeletons,
  `prefers-reduced-motion` support, fully responsive (sidebar → hamburger)
- **Dark mode** — topbar/settings toggle, persisted, respects
  `prefers-color-scheme`, applied before first paint (no flash)
- **Command palette** — `Ctrl/Cmd+K`: fuzzy search over pages, actions and
  applications, arrow-key + Enter navigation
- **Keyboard shortcuts** — `n` new application, `/` focus search, `Alt+1–6`
  switch pages, `?` shortcuts help, `Esc` closes dialogs
- **Toast notifications** — success/info/error for every action
- **Modal dialogs** — add/edit application, application detail, delete
  confirmation, import choice, shortcuts help (blur overlay, focus trap)
- **Profile & settings page** — name, headline, target role, weekly target,
  follow-up interval, theme; avatar initials in sidebar/topbar
- **Weekly goal** — applications applied this week (Mon–Sun) vs target with an
  animated SVG progress ring and inline target editing
- **Smart insights** — conversion funnel Applied → Assessment → Interview →
  Offer with per-stage conversion %, best response day (with honest
  "not enough data" state), response rate, top location, stale applications
- **Follow-up reminders** — overdue follow-ups on Dashboard + Calendar with
  "mark followed up", snooze +3 days, and open-detail actions
- **Notes timeline** — per-application chronological timeline (created, status
  changes incl. Kanban moves, manual notes) in the detail modal
- **Tags/labels** — colour-coded tags, tag editor with suggestions, filter by tag
- **Bulk actions** — multi-select with bulk status change, bulk tag,
  export selected, bulk delete
- **Import / export** — export CSV (Excel-friendly) or JSON; import CSV/JSON
  with header-alias mapping, validation, skipped-row reporting, and a
  Merge/Replace choice
- **Printable report** — clean print layout: profile header, summary stats,
  funnel, and an applications table

## Core features

- **Dashboard** — gradient hero, goal ring, reminders, insights, charts,
  upcoming interviews, recent applications
- **Applications** — add/edit/delete (company, role, location, status, date
  applied, interview date, follow-up date, tags, notes); search, status/tag
  filters, sort options
- **Kanban board** — one column per status; HTML5 drag-and-drop, arrow buttons,
  or status dropdown; tags/follow-up shown on cards, click for detail
- **Analytics** — custom SVG/CSS charts (no chart library): donut + bars by
  status, applications by month (last 6 months), response/interview rates,
  insights panel, print report
- **Calendar & reminders** — month calendar with interview + follow-up markers,
  per-day details, upcoming-interview reminders with Today/Tomorrow badges
- Old `localStorage` data is migrated automatically to the new data model
- Java REST API: full CRUD + stats, monthly stats, insights, follow-ups,
  weekly-goal and timeline endpoints — zero external dependencies

## Architecture

```
frontend/   React.js (Vite) — components, custom hook, pages
  src/
    components/  StatsBar, ApplicationForm, ApplicationCard, ApplicationDetail
                 (timeline), AnalyticsCharts, KanbanBoard, CalendarView,
                 Modal, Toasts, CommandPalette, EmptyState, InsightsPanel,
                 FollowUpReminders, WeeklyGoal, PrintReport
    hooks/       useApplications (CRUD + search/filter/sort + bulk + import)
    pages/       Dashboard, Applications, Kanban, Analytics, Calendar, Settings
    utils/       analytics.js, insights.js (funnel, best day, goals, follow-ups),
                 csv.js (CSV/JSON import + export)
    storage.js   localStorage persistence, settings, status/tag constants
    styles.css   design system (light/dark variables, gradients, glass, print)
backend/    Plain Java REST API (com.sun.net.httpserver, no dependencies)
  src/Main.java
db/         MySQL schema (applications, tags, application_tags, timeline_entries)
  schema.sql
```

The frontend works standalone with localStorage. The backend exposes the same
data model (including `tags`, `followUpDate`, `timeline`) as a REST API, ready
to be wired to the frontend with `fetch` and to MySQL via JDBC.

## Run the frontend

```bash
cd frontend
npm install
npm run dev        # http://localhost:5173
npm run build      # production build into dist/
```

## Run the backend

Requires JDK 11+ (no build tool or dependencies needed):

```bash
cd backend
javac -d out src/Main.java
java -cp out Main          # http://localhost:8080
```

### API

| Method | Endpoint                              | Description                                   |
|--------|---------------------------------------|-----------------------------------------------|
| GET    | `/api/health`                         | Health check                                  |
| GET    | `/api/applications`                   | List all (`?status=APPLIED`)                  |
| POST   | `/api/applications`                   | Create (auto-adds CREATED timeline entry)     |
| GET    | `/api/applications/{id}`              | Get one                                       |
| PUT    | `/api/applications/{id}`              | Update (status change adds timeline entry)    |
| DELETE | `/api/applications/{id}`              | Delete                                        |
| GET    | `/api/applications/{id}/timeline`     | Timeline entries for one application          |
| POST   | `/api/applications/{id}/timeline`     | Add a note entry `{"text":"..."}` → 201       |
| GET    | `/api/stats`                          | Counts by status + response rate              |
| GET    | `/api/stats/monthly`                  | Applications per month                        |
| GET    | `/api/insights`                       | Funnel, conversions, best response weekday, overdue follow-ups |
| GET    | `/api/follow-ups?days=7`              | Overdue / stale applications needing follow-up |
| GET    | `/api/goals/weekly?target=10`         | This week's applications vs target (Mon–Sun)  |

Example:

```bash
curl -X POST http://localhost:8080/api/applications \
  -H "Content-Type: application/json" \
  -d '{"company":"Zoho","role":"Software Developer","location":"Chennai","status":"INTERVIEW","appliedDate":"2026-12-08","interviewDate":"2026-12-15","followUpDate":"2026-12-12","tags":["Referral"],"notes":""}'

curl http://localhost:8080/api/insights
curl "http://localhost:8080/api/follow-ups?days=7"
curl "http://localhost:8080/api/goals/weekly?target=10"
```

## Database

```bash
mysql -u root -p < db/schema.sql
```

The schema includes `follow_up_date`, a normalized `tags` + `application_tags`
join table, and `timeline_entries`, plus example queries for the funnel,
best response weekday, overdue follow-ups, weekly goal, and tag filtering
that match the API endpoints. A commented `ALTER TABLE` migration is included
for existing databases.

## Tech stack

React.js · JavaScript · HTML5 · CSS3 · Java · MySQL
