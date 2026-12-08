-- Job Application Tracker - MySQL schema
-- The Java backend currently uses an in-memory store with the same shape;
-- this schema is the production persistence design for the same API.
--
-- API <-> schema mapping:
--   applications.followUpDate  -> applications.follow_up_date
--   applications.tags[]        -> tags + application_tags (many-to-many)
--   applications.timeline[]    -> timeline_entries (one-to-many)
--   timeline entry {at,type,text} -> occurred_at / entry_type / entry_text

CREATE DATABASE IF NOT EXISTS job_tracker;
USE job_tracker;

CREATE TABLE IF NOT EXISTS applications (
    id             BIGINT       NOT NULL AUTO_INCREMENT,
    company        VARCHAR(150) NOT NULL,
    role           VARCHAR(150) NOT NULL,
    location       VARCHAR(100) DEFAULT '',
    status         ENUM('APPLIED', 'ASSESSMENT', 'INTERVIEW', 'OFFER', 'REJECTED')
                                NOT NULL DEFAULT 'APPLIED',
    applied_date   DATE         DEFAULT NULL,
    interview_date DATE         DEFAULT NULL,
    follow_up_date DATE         DEFAULT NULL,  -- NULL = no follow-up planned
    notes          TEXT,
    created_at     TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at     TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP
                                ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    INDEX idx_status (status),
    INDEX idx_applied_date (applied_date),
    INDEX idx_interview_date (interview_date),
    INDEX idx_follow_up_date (follow_up_date),
    -- Follow-up scan: live applications ordered by when they are due.
    INDEX idx_status_follow_up (status, follow_up_date)
) ENGINE = InnoDB;

-- Tags are shared labels (e.g. 'Naukri', 'Hybrid', 'Referral'), so they get
-- their own table + join table instead of a JSON column: filtering or
-- counting by tag stays a plain indexed join.
CREATE TABLE IF NOT EXISTS tags (
    id         BIGINT       NOT NULL AUTO_INCREMENT,
    name       VARCHAR(60)  NOT NULL,
    created_at TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uq_tag_name (name)
) ENGINE = InnoDB;

CREATE TABLE IF NOT EXISTS application_tags (
    application_id BIGINT NOT NULL,
    tag_id         BIGINT NOT NULL,
    PRIMARY KEY (application_id, tag_id),
    INDEX idx_application_tags_tag (tag_id),
    CONSTRAINT fk_application_tags_application
        FOREIGN KEY (application_id) REFERENCES applications (id)
        ON DELETE CASCADE,
    CONSTRAINT fk_application_tags_tag
        FOREIGN KEY (tag_id) REFERENCES tags (id)
        ON DELETE CASCADE
) ENGINE = InnoDB;

-- One row per timeline event. The API auto-creates a CREATED entry when an
-- application is created and a STATUS_CHANGE entry when its status changes
-- via PUT; POST /api/applications/{id}/timeline adds a NOTE entry.
CREATE TABLE IF NOT EXISTS timeline_entries (
    id             BIGINT      NOT NULL AUTO_INCREMENT,
    application_id BIGINT      NOT NULL,
    entry_type     VARCHAR(30) NOT NULL DEFAULT 'NOTE',
                   -- 'CREATED', 'STATUS_CHANGE', 'NOTE' (custom types allowed)
    entry_text     TEXT        NOT NULL,
    occurred_at    TIMESTAMP   NOT NULL DEFAULT CURRENT_TIMESTAMP,
    created_at     TIMESTAMP   NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    INDEX idx_timeline_application_time (application_id, occurred_at),
    INDEX idx_timeline_type (entry_type),
    CONSTRAINT fk_timeline_application
        FOREIGN KEY (application_id) REFERENCES applications (id)
        ON DELETE CASCADE
) ENGINE = InnoDB;

-- Migrating an existing database created from the previous schema?
-- CREATE TABLE IF NOT EXISTS above will not add new columns to a table that
-- already exists, so run this once instead:
--   ALTER TABLE applications
--       ADD COLUMN follow_up_date DATE DEFAULT NULL AFTER interview_date,
--       ADD INDEX idx_follow_up_date (follow_up_date),
--       ADD INDEX idx_status_follow_up (status, follow_up_date);
-- (tags, application_tags and timeline_entries are new tables and are
-- created by the statements above either way.)

-- Sample data (same seed as the Java backend)
INSERT INTO applications (company, role, location, status, applied_date, follow_up_date, notes) VALUES
    ('Infosys',     'Specialist Programmer (Trainee)', 'Hyderabad', 'APPLIED',    '2026-12-08', '2026-12-15', 'Via Naukri'),
    ('Honeywell',   'Software Engineer I',             'Bengaluru', 'APPLIED',    '2026-12-08', '2026-12-15', 'Hybrid'),
    ('CloudKaptan', 'Software Development Apprentice', 'Kolkata',   'ASSESSMENT', '2026-12-08', '2026-12-10', 'Aptitude test expected');

INSERT IGNORE INTO tags (name) VALUES ('Naukri'), ('Hybrid'), ('Assessment');

INSERT IGNORE INTO application_tags (application_id, tag_id)
SELECT a.id, t.id
FROM applications a
JOIN tags t ON (a.company = 'Infosys'     AND t.name = 'Naukri')
            OR (a.company = 'Honeywell'   AND t.name = 'Hybrid')
            OR (a.company = 'CloudKaptan' AND t.name = 'Assessment');

INSERT INTO timeline_entries (application_id, entry_type, entry_text, occurred_at)
SELECT id, 'CREATED', 'Application created with status APPLIED', '2026-12-08 09:00:00'
FROM applications WHERE company IN ('Infosys', 'Honeywell');

INSERT INTO timeline_entries (application_id, entry_type, entry_text, occurred_at)
SELECT id, 'CREATED', 'Application created with status APPLIED', '2026-12-08 09:00:00'
FROM applications WHERE company = 'CloudKaptan';

INSERT INTO timeline_entries (application_id, entry_type, entry_text, occurred_at)
SELECT id, 'STATUS_CHANGE', 'Status changed from APPLIED to ASSESSMENT', '2026-12-08 10:00:00'
FROM applications WHERE company = 'CloudKaptan';

-- Dashboard stats query (matches GET /api/stats)
SELECT status, COUNT(*) AS total
FROM applications
GROUP BY status;

-- Monthly stats query (matches GET /api/stats/monthly)
SELECT DATE_FORMAT(applied_date, '%Y-%m') AS month, COUNT(*) AS total
FROM applications
WHERE applied_date IS NOT NULL
GROUP BY month
ORDER BY month;

-- Upcoming interviews / reminders
SELECT company, role, interview_date
FROM applications
WHERE interview_date >= CURDATE()
ORDER BY interview_date;

-- Conversion funnel (matches GET /api/insights "funnel")
-- Counts are cumulative: an INTERVIEW application also counts towards
-- Applied and Assessment. REJECTED counts only as Applied, since the stage
-- it reached is unknown. Conversion % is vs. the previous stage.
SELECT
    COUNT(*) AS applied,
    SUM(status IN ('ASSESSMENT', 'INTERVIEW', 'OFFER')) AS assessment,
    SUM(status IN ('INTERVIEW', 'OFFER'))               AS interview,
    SUM(status = 'OFFER')                               AS offer,
    ROUND(100 * SUM(status IN ('ASSESSMENT', 'INTERVIEW', 'OFFER'))
              / NULLIF(COUNT(*), 0))                    AS applied_to_assessment_pct,
    ROUND(100 * SUM(status IN ('INTERVIEW', 'OFFER'))
              / NULLIF(SUM(status IN ('ASSESSMENT', 'INTERVIEW', 'OFFER')), 0))
                                                        AS assessment_to_interview_pct,
    ROUND(100 * SUM(status = 'OFFER')
              / NULLIF(SUM(status IN ('INTERVIEW', 'OFFER')), 0))
                                                        AS interview_to_offer_pct,
    -- Response rate: share that moved beyond APPLIED.
    ROUND(100 * SUM(status <> 'APPLIED') / NULLIF(COUNT(*), 0))
                                                        AS response_rate_pct
FROM applications;

-- Best response weekday (matches GET /api/insights "weekdayStats"):
-- responses grouped by the weekday the application was sent.
SELECT DAYNAME(applied_date) AS weekday,
       COUNT(*)              AS applied,
       SUM(status <> 'APPLIED') AS responses,
       ROUND(100 * SUM(status <> 'APPLIED') / COUNT(*)) AS response_rate_pct
FROM applications
WHERE applied_date IS NOT NULL
GROUP BY WEEKDAY(applied_date), DAYNAME(applied_date)
ORDER BY responses DESC, WEEKDAY(applied_date);

-- Applications needing a follow-up (matches GET /api/follow-ups?days=7):
-- follow-up date already passed, OR still APPLIED and applied more than
-- @stale_days ago. Terminal statuses never need a follow-up.
SET @stale_days = 7;
SELECT id, company, role, status, applied_date, follow_up_date,
       DATEDIFF(CURDATE(), applied_date) AS days_since_applied,
       CASE
           WHEN follow_up_date < CURDATE()
                AND status = 'APPLIED'
                AND applied_date < CURDATE() - INTERVAL @stale_days DAY
               THEN 'OVERDUE_FOLLOW_UP_AND_STALE'
           WHEN follow_up_date < CURDATE() THEN 'OVERDUE_FOLLOW_UP'
           ELSE 'STALE_APPLIED'
       END AS follow_up_reason
FROM applications
WHERE status NOT IN ('OFFER', 'REJECTED')
  AND (follow_up_date < CURDATE()
       OR (status = 'APPLIED'
           AND applied_date < CURDATE() - INTERVAL @stale_days DAY))
ORDER BY CASE WHEN follow_up_date < CURDATE() THEN follow_up_date ELSE applied_date END, id;

-- Overdue follow-up count only (matches GET /api/insights "overdueFollowUps")
SELECT COUNT(*) AS overdue_follow_ups
FROM applications
WHERE status NOT IN ('OFFER', 'REJECTED')
  AND follow_up_date < CURDATE();

-- Weekly application goal (matches GET /api/goals/weekly?target=10):
-- applications sent in the current Monday-Sunday week vs. the target.
SET @weekly_target = 10;
SELECT DATE_SUB(CURDATE(), INTERVAL WEEKDAY(CURDATE()) DAY)            AS week_start,
       DATE_SUB(CURDATE(), INTERVAL WEEKDAY(CURDATE()) - 6 DAY)        AS week_end,
       COUNT(*)                                                        AS applied,
       @weekly_target                                                  AS target,
       ROUND(100 * COUNT(*) / @weekly_target)                          AS percent,
       GREATEST(@weekly_target - COUNT(*), 0)                          AS remaining
FROM applications
WHERE applied_date >= DATE_SUB(CURDATE(), INTERVAL WEEKDAY(CURDATE()) DAY)
  AND applied_date <  DATE_SUB(CURDATE(), INTERVAL WEEKDAY(CURDATE()) - 7 DAY);

-- Applications with their tags (matches the "tags" array in the API)
SELECT a.id, a.company, a.role, a.status, a.follow_up_date,
       GROUP_CONCAT(t.name ORDER BY t.name SEPARATOR ',') AS tags
FROM applications a
LEFT JOIN application_tags at ON at.application_id = a.id
LEFT JOIN tags t              ON t.id = at.tag_id
GROUP BY a.id, a.company, a.role, a.status, a.follow_up_date
ORDER BY a.id;

-- Filter by tag, e.g. everything tagged 'Naukri'
SELECT a.id, a.company, a.role, a.status
FROM applications a
JOIN application_tags at ON at.application_id = a.id
JOIN tags t              ON t.id = at.tag_id
WHERE t.name = 'Naukri'
ORDER BY a.id;

-- Timeline for one application (matches the "timeline" array in the API)
SELECT id, application_id, occurred_at AS at, entry_type AS type, entry_text AS text
FROM timeline_entries
WHERE application_id = 1
ORDER BY occurred_at, id;
