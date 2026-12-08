import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;

import java.io.IOException;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.time.DayOfWeek;
import java.time.Instant;
import java.time.LocalDate;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicLong;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Job Application Tracker - REST API backend.
 *
 * Plain Java (JDK built-in HTTP server), no external dependencies.
 * Data is kept in an in-memory store; db/schema.sql shows the MySQL
 * schema this API is designed to sit on top of.
 *
 * Endpoints:
 *   GET    /api/health                       -> health check
 *   GET    /api/applications                 -> list all (optional ?status=APPLIED)
 *   POST   /api/applications                 -> create (auto-adds a CREATED timeline entry)
 *   GET    /api/applications/{id}            -> get one
 *   PUT    /api/applications/{id}            -> update (auto-adds a STATUS_CHANGE
 *                                               timeline entry when status changes)
 *   DELETE /api/applications/{id}            -> delete
 *   POST   /api/applications/{id}/timeline   -> add a timeline note {"text":"..."}
 *                                               (201, returns the created entry)
 *   GET    /api/applications/{id}/timeline   -> list that application's timeline entries
 *   GET    /api/stats                        -> counts by status + response rate
 *   GET    /api/stats/monthly                -> applications per month (by appliedDate)
 *   GET    /api/insights                     -> conversion funnel, response rate,
 *                                               best response weekday, overdue follow-ups
 *   GET    /api/follow-ups?days=7            -> applications needing a follow-up
 *   GET    /api/goals/weekly?target=10       -> progress vs this week's (Mon-Sun) goal
 *
 * Application JSON:
 *   {"id":1,"company":"Infosys","role":"...","location":"Hyderabad",
 *    "status":"APPLIED","appliedDate":"2026-12-08","interviewDate":"",
 *    "followUpDate":"2026-12-15","notes":"Via Naukri","tags":["Naukri"],
 *    "timeline":[{"id":1,"applicationId":1,"at":"2026-12-08T09:00:00Z",
 *                 "type":"CREATED","text":"Application created with status APPLIED"}]}
 * followUpDate / interviewDate are "YYYY-MM-DD" or "" when unset.
 * Timeline entry types: CREATED, STATUS_CHANGE, NOTE (custom types are
 * accepted on POST /timeline and stored upper-cased).
 */
public class Main {

    // ---------- Model ----------

    static class TimelineEntry {
        long id;
        long applicationId;
        String at = "";   // ISO-8601 instant, e.g. 2026-12-08T09:00:00Z
        String type = "NOTE";
        String text = "";

        String toJson() {
            return "{"
                    + "\"id\":" + id
                    + ",\"applicationId\":" + applicationId
                    + ",\"at\":" + jsonString(at)
                    + ",\"type\":" + jsonString(type)
                    + ",\"text\":" + jsonString(text)
                    + "}";
        }
    }

    static class Application {
        long id;
        String company = "";
        String role = "";
        String location = "";
        String status = "APPLIED"; // APPLIED, ASSESSMENT, INTERVIEW, OFFER, REJECTED
        String appliedDate = "";   // YYYY-MM-DD
        String interviewDate = ""; // YYYY-MM-DD, empty if none scheduled
        String followUpDate = "";  // YYYY-MM-DD, empty if no follow-up planned
        String notes = "";
        List<String> tags = new ArrayList<>();
        List<TimelineEntry> timeline = Collections.synchronizedList(new ArrayList<>());
        /** True when the request JSON actually contained a "timeline" array. */
        boolean timelinePresent = false;

        String toJson() {
            return toJson("");
        }

        /** @param extraFields extra ,"key":value pairs to splice in (may be ""). */
        String toJson(String extraFields) {
            StringBuilder sb = new StringBuilder("{");
            sb.append("\"id\":").append(id);
            sb.append(",\"company\":").append(jsonString(company));
            sb.append(",\"role\":").append(jsonString(role));
            sb.append(",\"location\":").append(jsonString(location));
            sb.append(",\"status\":").append(jsonString(status));
            sb.append(",\"appliedDate\":").append(jsonString(appliedDate));
            sb.append(",\"interviewDate\":").append(jsonString(interviewDate));
            sb.append(",\"followUpDate\":").append(jsonString(followUpDate));
            sb.append(",\"notes\":").append(jsonString(notes));
            sb.append(",\"tags\":").append(stringArrayJson(tags));
            sb.append(",\"timeline\":[");
            synchronized (timeline) {
                for (int i = 0; i < timeline.size(); i++) {
                    if (i > 0) sb.append(",");
                    sb.append(timeline.get(i).toJson());
                }
            }
            sb.append("]");
            if (extraFields != null && !extraFields.isEmpty()) sb.append(extraFields);
            return sb.append("}").toString();
        }
    }

    // ---------- In-memory store ----------

    private static final Map<Long, Application> STORE = new ConcurrentHashMap<>();
    private static final AtomicLong NEXT_ID = new AtomicLong(1);
    private static final AtomicLong NEXT_TIMELINE_ID = new AtomicLong(1);

    private static TimelineEntry addTimeline(Application app, String type, String text, String at) {
        TimelineEntry entry = new TimelineEntry();
        entry.id = NEXT_TIMELINE_ID.getAndIncrement();
        entry.applicationId = app.id;
        entry.at = (at == null || at.isEmpty()) ? Instant.now().toString() : at;
        entry.type = (type == null || type.trim().isEmpty())
                ? "NOTE" : type.trim().toUpperCase();
        entry.text = text == null ? "" : text;
        app.timeline.add(entry);
        return entry;
    }

    private static Application create(Application input) {
        Application app = new Application();
        app.id = NEXT_ID.getAndIncrement();
        app.company = input.company;
        app.role = input.role;
        app.location = input.location;
        app.status = input.status;
        app.appliedDate = input.appliedDate;
        app.interviewDate = input.interviewDate;
        app.followUpDate = input.followUpDate;
        app.notes = input.notes;
        app.tags = new ArrayList<>(input.tags);
        STORE.put(app.id, app);
        if (input.timelinePresent && !input.timeline.isEmpty()) {
            // Imported application: keep its history (re-stamped with our ids).
            for (TimelineEntry e : input.timeline) {
                addTimeline(app, e.type, e.text, e.at);
            }
        } else {
            addTimeline(app, "CREATED",
                    "Application created with status " + app.status, null);
        }
        return app;
    }

    private static Application seedApp(String company, String role, String location,
                                       String status, String appliedDate, String followUpDate,
                                       String notes, String... tags) {
        Application input = new Application();
        input.company = company;
        input.role = role;
        input.location = location;
        input.status = status;
        input.appliedDate = appliedDate;
        input.followUpDate = followUpDate;
        input.notes = notes;
        input.tags = new ArrayList<>(List.of(tags));
        Application app = create(input);
        // Back-date the seed CREATED entry to the applied date.
        app.timeline.get(0).at = appliedDate + "T09:00:00Z";
        return app;
    }

    private static void seed() {
        seedApp("Infosys", "Specialist Programmer (Trainee)", "Hyderabad", "APPLIED",
                "2026-12-08", "2026-12-15", "Via Naukri", "Naukri");
        seedApp("Honeywell", "Software Engineer I", "Bengaluru", "APPLIED",
                "2026-12-08", "2026-12-15", "Hybrid", "Hybrid");
        Application cloudKaptan = seedApp("CloudKaptan", "Software Development Apprentice",
                "Kolkata", "ASSESSMENT", "2026-12-08", "2026-12-10",
                "Aptitude test expected", "Assessment");
        cloudKaptan.timeline.get(0).text = "Application created with status APPLIED";
        addTimeline(cloudKaptan, "STATUS_CHANGE",
                "Status changed from APPLIED to ASSESSMENT", "2026-12-08T10:00:00Z");
    }

    // ---------- Server ----------

    public static void main(String[] args) throws IOException {
        int port = args.length > 0 ? Integer.parseInt(args[0]) : 8080;
        seed();

        HttpServer server = HttpServer.create(new InetSocketAddress(port), 0);
        server.createContext("/api", Main::handle);
        server.setExecutor(java.util.concurrent.Executors.newCachedThreadPool());
        server.start();
        System.out.println("Job Tracker API running on http://localhost:" + port + "/api/applications");
    }

    private static void handle(HttpExchange exchange) throws IOException {
        String path = exchange.getRequestURI().getPath();
        String method = exchange.getRequestMethod();
        String query = exchange.getRequestURI().getRawQuery();

        try {
            if (method.equals("OPTIONS")) {
                send(exchange, 204, "");
            } else if (path.equals("/api/health")) {
                send(exchange, 200, "{\"status\":\"ok\"}");
            } else if (path.equals("/api/stats")) {
                send(exchange, 200, statsJson());
            } else if (path.equals("/api/stats/monthly")) {
                send(exchange, 200, monthlyStatsJson());
            } else if (path.equals("/api/insights")) {
                send(exchange, 200, insightsJson());
            } else if (path.equals("/api/follow-ups")) {
                if (!method.equals("GET")) {
                    send(exchange, 405, error("Method not allowed"));
                } else {
                    int days = intParam(query, "days", 7);
                    if (days < 0) {
                        send(exchange, 400, error("days must be >= 0"));
                    } else {
                        send(exchange, 200, followUpsJson(days));
                    }
                }
            } else if (path.equals("/api/goals/weekly")) {
                if (!method.equals("GET")) {
                    send(exchange, 405, error("Method not allowed"));
                } else {
                    int target = intParam(query, "target", 10);
                    if (target <= 0) {
                        send(exchange, 400, error("target must be > 0"));
                    } else {
                        send(exchange, 200, weeklyGoalJson(target));
                    }
                }
            } else if (path.equals("/api/applications")) {
                if (method.equals("GET")) {
                    send(exchange, 200, listJson(queryParam(query, "status")));
                } else if (method.equals("POST")) {
                    Application saved = create(fromJson(readBody(exchange)));
                    send(exchange, 201, saved.toJson());
                } else {
                    send(exchange, 405, error("Method not allowed"));
                }
            } else if (path.startsWith("/api/applications/")) {
                handleApplication(exchange, path, method);
            } else {
                send(exchange, 404, error("Not found"));
            }
        } catch (NumberFormatException e) {
            send(exchange, 400, error("Invalid id or numeric parameter"));
        } catch (Exception e) {
            send(exchange, 500, error("Server error: " + e.getMessage()));
        }
    }

    /** /api/applications/{id} and /api/applications/{id}/timeline */
    private static void handleApplication(HttpExchange exchange, String path, String method)
            throws IOException {
        String[] parts = path.substring("/api/applications/".length()).split("/");
        long id = Long.parseLong(parts[0]); // NumberFormatException -> 400 in caller
        Application existing = STORE.get(id);
        if (existing == null) {
            send(exchange, 404, error("Application not found"));
            return;
        }

        if (parts.length == 2 && parts[1].equals("timeline")) {
            if (method.equals("POST")) {
                String body = readBody(exchange);
                String text = field(body, "text");
                if (text.trim().isEmpty()) text = field(body, "note"); // alias
                if (text.trim().isEmpty()) {
                    send(exchange, 400, error("Timeline entry text is required"));
                    return;
                }
                String type = field(body, "type");
                TimelineEntry entry = addTimeline(existing,
                        type.isEmpty() ? "NOTE" : type, text, field(body, "at"));
                send(exchange, 201, entry.toJson());
            } else if (method.equals("GET")) {
                StringBuilder sb = new StringBuilder("[");
                synchronized (existing.timeline) {
                    for (int i = 0; i < existing.timeline.size(); i++) {
                        if (i > 0) sb.append(",");
                        sb.append(existing.timeline.get(i).toJson());
                    }
                }
                send(exchange, 200, sb.append("]").toString());
            } else {
                send(exchange, 405, error("Method not allowed"));
            }
            return;
        }
        if (parts.length != 1) {
            send(exchange, 404, error("Not found"));
            return;
        }

        if (method.equals("GET")) {
            send(exchange, 200, existing.toJson());
        } else if (method.equals("PUT")) {
            Application update = fromJson(readBody(exchange));
            synchronized (existing) {
                String oldStatus = existing.status;
                existing.company = update.company;
                existing.role = update.role;
                existing.location = update.location;
                existing.status = update.status;
                existing.appliedDate = update.appliedDate;
                existing.interviewDate = update.interviewDate;
                existing.followUpDate = update.followUpDate;
                existing.notes = update.notes;
                existing.tags = new ArrayList<>(update.tags);
                if (update.timelinePresent) {
                    // Client sent the full history: adopt it (re-stamped ids),
                    // keeping entry order. Server-managed otherwise (below).
                    List<TimelineEntry> adopted =
                            Collections.synchronizedList(new ArrayList<>());
                    for (TimelineEntry e : update.timeline) {
                        TimelineEntry copy = new TimelineEntry();
                        copy.id = NEXT_TIMELINE_ID.getAndIncrement();
                        copy.applicationId = existing.id;
                        copy.at = e.at.isEmpty() ? Instant.now().toString() : e.at;
                        copy.type = e.type.isEmpty() ? "NOTE" : e.type.toUpperCase();
                        copy.text = e.text;
                        adopted.add(copy);
                    }
                    existing.timeline = adopted;
                }
                if (!oldStatus.equals(existing.status)
                        && !alreadyRecorded(existing.timeline, existing.status)) {
                    addTimeline(existing, "STATUS_CHANGE",
                            "Status changed from " + oldStatus + " to " + existing.status, null);
                }
            }
            send(exchange, 200, existing.toJson());
        } else if (method.equals("DELETE")) {
            STORE.remove(id);
            send(exchange, 200, "{\"deleted\":" + id + "}");
        } else {
            send(exchange, 405, error("Method not allowed"));
        }
    }

    /** True if the last entry already records a move to {@code newStatus}
     *  (avoids duplicating a status entry the client added itself). */
    private static boolean alreadyRecorded(List<TimelineEntry> timeline, String newStatus) {
        synchronized (timeline) {
            if (timeline.isEmpty()) return false;
            TimelineEntry last = timeline.get(timeline.size() - 1);
            return "STATUS_CHANGE".equalsIgnoreCase(last.type)
                    && last.text != null
                    && last.text.toUpperCase().contains(newStatus.toUpperCase());
        }
    }

    // ---------- List / stats (existing endpoints, unchanged shapes) ----------

    private static List<Application> sortedApps() {
        List<Application> all = new ArrayList<>(STORE.values());
        all.sort(Comparator.comparingLong(a -> a.id));
        return all;
    }

    private static String listJson(String statusFilter) {
        StringBuilder sb = new StringBuilder("[");
        boolean first = true;
        for (Application app : sortedApps()) {
            if (statusFilter != null && !app.status.equalsIgnoreCase(statusFilter)) continue;
            if (!first) sb.append(",");
            sb.append(app.toJson());
            first = false;
        }
        return sb.append("]").toString();
    }

    private static long countByStatus(String status) {
        return STORE.values().stream().filter(a -> a.status.equals(status)).count();
    }

    /** Response rate: share of applications that moved beyond APPLIED. */
    private static long respondedCount() {
        return STORE.values().stream().filter(a -> !"APPLIED".equals(a.status)).count();
    }

    private static long percent(long part, long whole) {
        return whole == 0 ? 0 : Math.round(part * 100.0 / whole);
    }

    private static String statsJson() {
        String[] statuses = {"APPLIED", "ASSESSMENT", "INTERVIEW", "OFFER", "REJECTED"};
        StringBuilder sb = new StringBuilder("{\"total\":").append(STORE.size());
        for (String status : statuses) {
            sb.append(",\"").append(status).append("\":").append(countByStatus(status));
        }
        long responded = respondedCount();
        sb.append(",\"responded\":").append(responded);
        sb.append(",\"responseRate\":").append(percent(responded, STORE.size()));
        return sb.append("}").toString();
    }

    /**
     * Applications grouped by month of appliedDate, oldest first.
     * Response: [{"month":"2026-12","count":3}, ...]
     * Applications with a blank or malformed appliedDate are skipped.
     */
    private static String monthlyStatsJson() {
        Map<String, Long> byMonth = new TreeMap<>();
        for (Application app : STORE.values()) {
            String date = app.appliedDate == null ? "" : app.appliedDate;
            if (!date.matches("\\d{4}-\\d{2}(-\\d{2})?")) continue;
            byMonth.merge(date.substring(0, 7), 1L, Long::sum);
        }
        StringBuilder sb = new StringBuilder("[");
        boolean first = true;
        for (Map.Entry<String, Long> entry : byMonth.entrySet()) {
            if (!first) sb.append(",");
            sb.append("{\"month\":").append(jsonString(entry.getKey()))
              .append(",\"count\":").append(entry.getValue()).append("}");
            first = false;
        }
        return sb.append("]").toString();
    }

    // ---------- Insights / follow-ups / weekly goal ----------

    private static LocalDate parseDate(String value) {
        if (value == null || value.trim().isEmpty()) return null;
        try {
            return LocalDate.parse(value.trim());
        } catch (DateTimeParseException e) {
            return null;
        }
    }

    private static boolean isTerminal(Application app) {
        return "OFFER".equals(app.status) || "REJECTED".equals(app.status);
    }

    /** followUpDate is set, in the past, and the application is still live. */
    private static boolean isOverdueFollowUp(Application app, LocalDate today) {
        LocalDate followUp = parseDate(app.followUpDate);
        return followUp != null && followUp.isBefore(today) && !isTerminal(app);
    }

    /**
     * GET /api/insights
     * Funnel counts are cumulative ("reached at least this stage"), derived
     * from current status: e.g. an INTERVIEW application also counts towards
     * Applied and Assessment. REJECTED applications count only as Applied,
     * since the stage they reached is unknown.
     * Best response weekday: among applications that got a response (status
     * beyond APPLIED), the weekday of appliedDate with the most responses.
     */
    private static String insightsJson() {
        LocalDate today = LocalDate.now();
        long total = STORE.size();
        long assessment = countByStatus("ASSESSMENT");
        long interview = countByStatus("INTERVIEW");
        long offer = countByStatus("OFFER");

        String[] stages = {"APPLIED", "ASSESSMENT", "INTERVIEW", "OFFER"};
        String[] labels = {"Applied", "Assessment", "Interview", "Offer"};
        long[] funnel = {total, assessment + interview + offer, interview + offer, offer};

        long responded = respondedCount();
        long overdue = STORE.values().stream()
                .filter(a -> isOverdueFollowUp(a, today)).count();

        // Responses (and applications) per weekday of appliedDate, Mon..Sun.
        Map<DayOfWeek, long[]> byWeekday = new LinkedHashMap<>(); // [applied, responses]
        for (DayOfWeek day : DayOfWeek.values()) byWeekday.put(day, new long[2]);
        for (Application app : STORE.values()) {
            LocalDate applied = parseDate(app.appliedDate);
            if (applied == null) continue;
            long[] counts = byWeekday.get(applied.getDayOfWeek());
            counts[0]++;
            if (!"APPLIED".equals(app.status)) counts[1]++;
        }
        DayOfWeek bestDay = null;
        long bestCount = 0;
        for (Map.Entry<DayOfWeek, long[]> e : byWeekday.entrySet()) {
            if (e.getValue()[1] > bestCount) {
                bestCount = e.getValue()[1];
                bestDay = e.getKey();
            }
        }

        StringBuilder sb = new StringBuilder("{");
        sb.append("\"total\":").append(total);

        sb.append(",\"funnel\":[");
        for (int i = 0; i < stages.length; i++) {
            if (i > 0) sb.append(",");
            long previous = i == 0 ? funnel[0] : funnel[i - 1];
            sb.append("{\"stage\":").append(jsonString(stages[i]))
              .append(",\"label\":").append(jsonString(labels[i]))
              .append(",\"count\":").append(funnel[i])
              .append(",\"conversionFromPrevious\":")
              .append(i == 0 ? 100 : percent(funnel[i], previous))
              .append(",\"conversionFromApplied\":").append(percent(funnel[i], total))
              .append("}");
        }
        sb.append("]");

        sb.append(",\"funnelCounts\":{");
        for (int i = 0; i < stages.length; i++) {
            if (i > 0) sb.append(",");
            sb.append(jsonString(stages[i])).append(":").append(funnel[i]);
        }
        sb.append("}");

        sb.append(",\"conversions\":{")
          .append("\"appliedToAssessment\":").append(percent(funnel[1], funnel[0]))
          .append(",\"assessmentToInterview\":").append(percent(funnel[2], funnel[1]))
          .append(",\"interviewToOffer\":").append(percent(funnel[3], funnel[2]))
          .append(",\"appliedToOffer\":").append(percent(funnel[3], funnel[0]))
          .append("}");

        sb.append(",\"responded\":").append(responded);
        sb.append(",\"responseRate\":").append(percent(responded, total));

        sb.append(",\"bestResponseWeekday\":")
          .append(bestDay == null ? "null" : jsonString(titleCase(bestDay.name())));
        sb.append(",\"bestResponseWeekdayCount\":").append(bestCount);

        sb.append(",\"responseWeekdayCounts\":{");
        boolean first = true;
        for (Map.Entry<DayOfWeek, long[]> e : byWeekday.entrySet()) {
            if (!first) sb.append(",");
            sb.append(jsonString(e.getKey().name())).append(":").append(e.getValue()[1]);
            first = false;
        }
        sb.append("}");

        sb.append(",\"weekdayStats\":[");
        first = true;
        for (Map.Entry<DayOfWeek, long[]> e : byWeekday.entrySet()) {
            if (!first) sb.append(",");
            sb.append("{\"weekday\":").append(jsonString(e.getKey().name()))
              .append(",\"label\":").append(jsonString(titleCase(e.getKey().name())))
              .append(",\"applied\":").append(e.getValue()[0])
              .append(",\"responses\":").append(e.getValue()[1])
              .append(",\"responseRate\":").append(percent(e.getValue()[1], e.getValue()[0]))
              .append("}");
            first = false;
        }
        sb.append("]");

        sb.append(",\"overdueFollowUps\":").append(overdue);
        sb.append(",\"overdueFollowUpCount\":").append(overdue);
        return sb.append("}").toString();
    }

    private static String titleCase(String upper) {
        return upper.charAt(0) + upper.substring(1).toLowerCase();
    }

    /**
     * GET /api/follow-ups?days=7
     * Live applications (not OFFER/REJECTED) where either followUpDate is
     * before today, or status is still APPLIED and appliedDate is more than
     * {@code days} days old. Sorted most-overdue first. Each item is a full
     * application object plus followUpReason and daysSinceApplied.
     */
    private static String followUpsJson(int days) {
        LocalDate today = LocalDate.now();
        LocalDate staleBefore = today.minusDays(days);

        List<Application> due = new ArrayList<>();
        Map<Long, String> reasons = new LinkedHashMap<>();
        for (Application app : STORE.values()) {
            if (isTerminal(app)) continue;
            boolean overdue = isOverdueFollowUp(app, today);
            LocalDate applied = parseDate(app.appliedDate);
            boolean stale = "APPLIED".equals(app.status)
                    && applied != null && applied.isBefore(staleBefore);
            if (!overdue && !stale) continue;
            due.add(app);
            reasons.put(app.id, overdue && stale ? "OVERDUE_FOLLOW_UP_AND_STALE"
                    : overdue ? "OVERDUE_FOLLOW_UP" : "STALE_APPLIED");
        }
        // Earliest effective due date first (followUpDate, else appliedDate).
        due.sort(Comparator.comparing((Application a) -> {
            LocalDate d = parseDate(a.followUpDate);
            if (d == null || !d.isBefore(today)) d = parseDate(a.appliedDate);
            return d == null ? LocalDate.MAX : d;
        }).thenComparingLong(a -> a.id));

        StringBuilder sb = new StringBuilder("[");
        boolean first = true;
        for (Application app : due) {
            if (!first) sb.append(",");
            LocalDate applied = parseDate(app.appliedDate);
            long daysSince = applied == null ? 0
                    : java.time.temporal.ChronoUnit.DAYS.between(applied, today);
            sb.append(app.toJson(",\"followUpReason\":" + jsonString(reasons.get(app.id))
                    + ",\"daysSinceApplied\":" + daysSince));
            first = false;
        }
        return sb.append("]").toString();
    }

    /**
     * GET /api/goals/weekly?target=10
     * Applications whose appliedDate falls in the current Mon-Sun week.
     */
    private static String weeklyGoalJson(int target) {
        LocalDate today = LocalDate.now();
        LocalDate weekStart = today.minusDays(today.getDayOfWeek().getValue() - 1L);
        LocalDate weekEnd = weekStart.plusDays(6);

        long applied = STORE.values().stream()
                .map(a -> parseDate(a.appliedDate))
                .filter(d -> d != null && !d.isBefore(weekStart) && !d.isAfter(weekEnd))
                .count();

        return "{"
                + "\"weekStart\":" + jsonString(weekStart.toString())
                + ",\"weekEnd\":" + jsonString(weekEnd.toString())
                + ",\"applied\":" + applied
                + ",\"count\":" + applied
                + ",\"target\":" + target
                + ",\"percent\":" + percent(applied, target)
                + ",\"remaining\":" + Math.max(0, target - applied)
                + "}";
    }

    // ---------- HTTP helpers ----------

    private static String queryParam(String query, String name) {
        if (query == null) return null;
        for (String pair : query.split("&")) {
            String[] kv = pair.split("=", 2);
            if (kv.length == 2 && kv[0].equals(name)) return kv[1];
        }
        return null;
    }

    private static int intParam(String query, String name, int defaultValue) {
        String value = queryParam(query, name);
        if (value == null || value.isEmpty()) return defaultValue;
        return Integer.parseInt(value); // NumberFormatException -> 400 in caller
    }

    private static String readBody(HttpExchange exchange) throws IOException {
        return new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8);
    }

    private static void send(HttpExchange exchange, int code, String json) throws IOException {
        byte[] bytes = json.getBytes(StandardCharsets.UTF_8);
        exchange.getResponseHeaders().set("Content-Type", "application/json");
        exchange.getResponseHeaders().set("Access-Control-Allow-Origin", "*");
        exchange.getResponseHeaders().set("Access-Control-Allow-Methods",
                "GET, POST, PUT, DELETE, OPTIONS");
        exchange.getResponseHeaders().set("Access-Control-Allow-Headers", "Content-Type");
        exchange.sendResponseHeaders(code, bytes.length == 0 ? -1 : bytes.length);
        if (bytes.length > 0) {
            try (OutputStream out = exchange.getResponseBody()) {
                out.write(bytes);
            }
        } else {
            exchange.close();
        }
    }

    private static String error(String message) {
        return "{\"error\":" + jsonString(message) + "}";
    }

    // ---------- Hand-rolled JSON ----------

    private static String jsonString(String value) {
        if (value == null) return "\"\"";
        StringBuilder sb = new StringBuilder("\"");
        for (int i = 0; i < value.length(); i++) {
            char c = value.charAt(i);
            switch (c) {
                case '"':  sb.append("\\\""); break;
                case '\\': sb.append("\\\\"); break;
                case '\n': sb.append("\\n"); break;
                case '\r': sb.append("\\r"); break;
                case '\t': sb.append("\\t"); break;
                case '\b': sb.append("\\b"); break;
                case '\f': sb.append("\\f"); break;
                default:
                    if (c < 0x20) sb.append(String.format("\\u%04x", (int) c));
                    else sb.append(c);
            }
        }
        return sb.append("\"").toString();
    }

    private static String stringArrayJson(List<String> values) {
        StringBuilder sb = new StringBuilder("[");
        if (values != null) {
            for (int i = 0; i < values.size(); i++) {
                if (i > 0) sb.append(",");
                sb.append(jsonString(values.get(i)));
            }
        }
        return sb.append("]").toString();
    }

    /**
     * Minimal JSON reader for this API's shapes: flat string fields, a string
     * array ("tags") and an array of flat objects ("timeline"). The arrays are
     * extracted first and stripped from the text so scalar field lookup can
     * never match a key that only appears inside a nested object.
     */
    private static Application fromJson(String json) {
        String body = json == null ? "" : json;
        Application app = new Application();

        app.tags = stringArrayField(body, "tags");
        List<String> timelineObjects = objectArrayField(body, "timeline");
        app.timelinePresent = timelineObjects != null;
        if (timelineObjects != null) {
            for (String objectJson : timelineObjects) {
                TimelineEntry entry = new TimelineEntry();
                entry.id = longField(objectJson, "id");
                entry.applicationId = longField(objectJson, "applicationId");
                entry.at = field(objectJson, "at");
                String type = field(objectJson, "type");
                entry.type = type.isEmpty() ? "NOTE" : type.toUpperCase();
                entry.text = field(objectJson, "text");
                if (entry.text.isEmpty()) entry.text = field(objectJson, "note");
                app.timeline.add(entry);
            }
        }

        String scalars = stripArrayField(stripArrayField(body, "tags"), "timeline");
        app.company = field(scalars, "company");
        app.role = field(scalars, "role");
        app.location = field(scalars, "location");
        String status = field(scalars, "status");
        app.status = status.isEmpty() ? "APPLIED" : status.toUpperCase();
        app.appliedDate = field(scalars, "appliedDate");
        app.interviewDate = field(scalars, "interviewDate");
        app.followUpDate = field(scalars, "followUpDate");
        app.notes = field(scalars, "notes");
        return app;
    }

    private static String field(String json, String name) {
        Pattern pattern = Pattern.compile("\"" + name + "\"\\s*:\\s*\"((?:[^\"\\\\]|\\\\.)*)\"");
        Matcher matcher = pattern.matcher(json == null ? "" : json);
        if (!matcher.find()) return "";
        return unescape(matcher.group(1));
    }

    private static long longField(String json, String name) {
        Pattern pattern = Pattern.compile("\"" + name + "\"\\s*:\\s*(-?\\d+)");
        Matcher matcher = pattern.matcher(json == null ? "" : json);
        if (!matcher.find()) return 0;
        try {
            return Long.parseLong(matcher.group(1));
        } catch (NumberFormatException e) {
            return 0;
        }
    }

    private static String unescape(String value) {
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < value.length(); i++) {
            char c = value.charAt(i);
            if (c != '\\' || i + 1 >= value.length()) {
                sb.append(c);
                continue;
            }
            char next = value.charAt(++i);
            switch (next) {
                case 'n': sb.append('\n'); break;
                case 'r': sb.append('\r'); break;
                case 't': sb.append('\t'); break;
                case 'b': sb.append('\b'); break;
                case 'f': sb.append('\f'); break;
                case 'u':
                    if (i + 4 < value.length()) {
                        try {
                            sb.append((char) Integer.parseInt(value.substring(i + 1, i + 5), 16));
                            i += 4;
                            break;
                        } catch (NumberFormatException ignored) {
                            // fall through: keep the literal 'u'
                        }
                    }
                    sb.append('u');
                    break;
                default: sb.append(next); // \" \\ \/ and anything else
            }
        }
        return sb.toString();
    }

    /**
     * Locates {@code "name": [ ... ]} and returns the [start, end) span of the
     * array (bracket-matched, string-aware), or null if absent / not an array.
     */
    private static int[] arraySpan(String json, String name) {
        Pattern pattern = Pattern.compile("\"" + name + "\"\\s*:\\s*\\[");
        Matcher matcher = pattern.matcher(json);
        if (!matcher.find()) return null;
        int start = matcher.end() - 1; // index of '['
        int depth = 0;
        boolean inString = false;
        for (int i = start; i < json.length(); i++) {
            char c = json.charAt(i);
            if (inString) {
                if (c == '\\') i++;               // skip escaped char
                else if (c == '"') inString = false;
            } else if (c == '"') {
                inString = true;
            } else if (c == '[' || c == '{') {
                depth++;
            } else if (c == ']' || c == '}') {
                if (--depth == 0) return new int[]{start, i + 1};
            }
        }
        return null; // unbalanced
    }

    /** JSON text with the named array field removed (for scalar lookup). */
    private static String stripArrayField(String json, String name) {
        int[] span = arraySpan(json, name);
        if (span == null) return json;
        return json.substring(0, span[0]) + "[]" + json.substring(span[1]);
    }

    /** Parses {@code "name": ["a", "b"]} into a list. Also accepts a plain
     *  comma-separated string ("name": "a,b") for convenience. Empty if absent. */
    private static List<String> stringArrayField(String json, String name) {
        List<String> values = new ArrayList<>();
        int[] span = arraySpan(json, name);
        if (span == null) {
            String csv = field(json, name);
            if (!csv.trim().isEmpty()) {
                for (String part : csv.split(",")) {
                    if (!part.trim().isEmpty()) values.add(part.trim());
                }
            }
            return values;
        }
        String array = json.substring(span[0], span[1]);
        Matcher matcher = Pattern.compile("\"((?:[^\"\\\\]|\\\\.)*)\"").matcher(array);
        while (matcher.find()) {
            String value = unescape(matcher.group(1)).trim();
            if (!value.isEmpty() && !values.contains(value)) values.add(value);
        }
        return values;
    }

    /**
     * Parses {@code "name": [{...}, {...}]} into the raw JSON of each object,
     * or null if the field is absent / not an array (empty list if "[]").
     */
    private static List<String> objectArrayField(String json, String name) {
        int[] span = arraySpan(json, name);
        if (span == null) return null;
        List<String> objects = new ArrayList<>();
        int depth = 0;
        int objectStart = -1;
        boolean inString = false;
        for (int i = span[0]; i < span[1]; i++) {
            char c = json.charAt(i);
            if (inString) {
                if (c == '\\') i++;
                else if (c == '"') inString = false;
            } else if (c == '"') {
                inString = true;
            } else if (c == '{') {
                if (depth++ == 0) objectStart = i;
            } else if (c == '}') {
                if (--depth == 0 && objectStart >= 0) {
                    objects.add(json.substring(objectStart, i + 1));
                    objectStart = -1;
                }
            }
        }
        return objects;
    }
}
