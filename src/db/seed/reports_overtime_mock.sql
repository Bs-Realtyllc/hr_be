-- =============================================================
--  Mock overtime for Reports → Overtime & Caps (local dev only)
--
--  Run after reports_punches_mock.sql and before reports_salary_mock.sql
--  (which pays the approved hours). Built the way the app builds it:
--
--  · 'worked' requests claim a real clock session (overtime_request_sessions);
--    their hours are that session's length to the nearest half hour. The
--    sessions are added here: Saturdays (the weekly off day), the Laxmi
--    Puja holiday, or evenings after the regular shift.
--  · 'planned' requests are pre-approvals. Once the date has passed an
--    admin/lead reconciles them: actual = the planned hours, capped at
--    what was clocked that day beyond the 8-hour shift (an evening session
--    is added for those). Future ones, and one past one, are still
--    awaiting reconciliation.
--  · November: three people go over the 40 h cap. December (through
--    Sat 2026-12-05): worked hours so far, plus planned hours awaiting the
--    rest of the month. Some pending and rejected requests in both.
--
--  Requests are tagged approved_by_name = 'mock:reports-overtime' (a legacy
--  column the app no longer shows); their clock sessions by a made-up
--  location (27.000002, 85.000002), apart from reports_punches_mock.sql's.
--  Keyed by employee email (two people are named Riya Sunar).
--
--  Safe to re-run: the tagged rows are deleted and re-inserted.
--
--  Run:  mysql -u <user> -p <db> < src/db/seed/reports_overtime_mock.sql
--  Undo: DELETE FROM overtime_requests WHERE approved_by_name = 'mock:reports-overtime';
--        DELETE FROM employee_daily_clock WHERE clock_in_lat = 27.000002 AND clock_in_lng = 85.000002;
-- =============================================================

DELETE FROM overtime_requests WHERE approved_by_name = 'mock:reports-overtime';   -- session links cascade
DELETE FROM employee_daily_clock WHERE clock_in_lat = 27.000002 AND clock_in_lng = 85.000002;

DROP TEMPORARY TABLE IF EXISTS ot;
CREATE TEMPORARY TABLE ot (
  email        VARCHAR(255),
  work_date    DATE,
  request_type VARCHAR(10),
  from_time    TIME NULL,        -- the clock session (Nepal time); NULL = none
  to_time      TIME NULL,
  planned      DECIMAL(5,2) NULL, -- planned requests: the pre-approved hours
  status       VARCHAR(10),
  reconcile    BOOLEAN,
  reason       VARCHAR(200)
);

INSERT INTO ot VALUES
  -- ── November 2026 ──
  -- Rama Bhattarai: 45 h → over the cap
  ('rama@gitgi.com',              '2026-11-07', 'worked',  '09:00', '19:00', NULL, 'approved', FALSE, 'Reports module release'),
  ('rama@gitgi.com',              '2026-11-14', 'worked',  '09:00', '19:30', NULL, 'approved', FALSE, 'Reports module release'),
  ('rama@gitgi.com',              '2026-11-17', 'worked',  '18:30', '22:30', NULL, 'approved', FALSE, 'Production hotfix'),
  ('rama@gitgi.com',              '2026-11-21', 'worked',  '09:30', '18:30', NULL, 'approved', FALSE, 'Sprint deadline'),
  ('rama@gitgi.com',              '2026-11-25', 'planned', '18:00', '22:00', 5,    'approved', TRUE,  'Client demo prep'),
  ('rama@gitgi.com',              '2026-11-27', 'worked',  '18:30', '22:00', NULL, 'approved', FALSE, 'Bug bash'),
  ('rama@gitgi.com',              '2026-11-28', 'worked',  '10:00', '14:00', NULL, 'approved', FALSE, 'Bug bash'),
  -- Kshitiz Gajurel: 44 h → over the cap
  ('kshitiz@gitgi.com',           '2026-11-07', 'worked',  '09:00', '19:00', NULL, 'approved', FALSE, 'Release week'),
  ('kshitiz@gitgi.com',           '2026-11-10', 'planned', '18:00', '23:00', 6,    'approved', TRUE,  'Server migration window'),
  ('kshitiz@gitgi.com',           '2026-11-14', 'worked',  '09:00', '19:00', NULL, 'approved', FALSE, 'Release week'),
  ('kshitiz@gitgi.com',           '2026-11-21', 'worked',  '09:00', '20:00', NULL, 'approved', FALSE, 'Production incident follow-up'),
  ('kshitiz@gitgi.com',           '2026-11-28', 'worked',  '09:00', '17:00', NULL, 'approved', FALSE, 'Sprint planning and reviews'),
  -- Prayash Jung Khadka: 42.5 h → over the cap, plus 4 h awaiting reconciliation
  ('prayashjungkhadka@gmail.com', '2026-11-08', 'worked',  '09:00', '18:00', NULL, 'approved', FALSE, 'Holiday on-call (Laxmi Puja)'),
  ('prayashjungkhadka@gmail.com', '2026-11-14', 'worked',  '09:00', '19:00', NULL, 'approved', FALSE, 'Analytics API'),
  ('prayashjungkhadka@gmail.com', '2026-11-21', 'worked',  '09:00', '21:00', NULL, 'approved', FALSE, 'Database migration'),
  ('prayashjungkhadka@gmail.com', '2026-11-24', 'worked',  '18:00', '22:30', NULL, 'approved', FALSE, 'Production hotfix'),
  ('prayashjungkhadka@gmail.com', '2026-11-26', 'worked',  '18:00', '22:00', NULL, 'approved', FALSE, 'Production hotfix'),
  ('prayashjungkhadka@gmail.com', '2026-11-28', 'worked',  '09:00', '12:00', NULL, 'approved', FALSE, 'Analytics API'),
  ('prayashjungkhadka@gmail.com', '2026-11-30', 'planned', NULL,    NULL,    4,    'approved', FALSE, 'Month-end batch jobs'),
  -- Within the cap
  ('archana@gitgi.com',           '2026-11-14', 'worked',  '09:00', '15:00', NULL, 'approved', FALSE, 'App store submission'),
  ('archana@gitgi.com',           '2026-11-20', 'worked',  '18:30', '21:30', NULL, 'approved', FALSE, 'Crash fix'),
  ('archana@gitgi.com',           '2026-11-23', 'worked',  '18:30', '21:00', NULL, 'pending',  FALSE, 'Crash fix follow-up'),
  ('riyasunar207@gmail.com',      '2026-11-21', 'worked',  '10:00', '16:00', NULL, 'approved', FALSE, 'Reports screens handoff'),
  ('dilip@gitgi.com',             '2026-11-08', 'worked',  '10:00', '14:00', NULL, 'approved', FALSE, 'Tihar campaign launch'),
  ('dilip@gitgi.com',             '2026-11-28', 'worked',  '10:00', '15:00', NULL, 'rejected', FALSE, 'Social media scheduling'),
  ('pradhanrajat499@gmail.com',   '2026-11-11', 'worked',  '18:00', '21:00', NULL, 'approved', FALSE, 'Inbox feature'),
  ('pradhanrajat499@gmail.com',   '2026-11-18', 'planned', '18:00', '20:30', 3,    'approved', TRUE,  'Inbox feature demo'),
  ('nirdeshika@gitgi.com',        '2026-11-21', 'worked',  '10:00', '14:00', NULL, 'approved', FALSE, 'Mobile attendance screen'),
  ('madhu@gitgi.com',             '2026-11-28', 'worked',  '09:00', '16:00', NULL, 'approved', FALSE, 'Month-end close'),
  ('admin.hr@bsrealtyllc.com',    '2026-11-28', 'worked',  '10:00', '13:30', NULL, 'pending',  FALSE, 'Policy acceptance follow-ups'),
  -- ── December 2026 ──
  ('rama@gitgi.com',              '2026-12-02', 'worked',  '18:30', '22:00', NULL, 'approved', FALSE, 'Reports QA fixes'),
  ('rama@gitgi.com',              '2026-12-05', 'worked',  '09:00', '17:00', NULL, 'pending',  FALSE, 'Goal status report'),
  ('rama@gitgi.com',              '2026-12-12', 'planned', NULL,    NULL,    8,    'approved', FALSE, 'Year-end release'),
  ('kshitiz@gitgi.com',           '2026-12-05', 'worked',  '09:00', '19:00', NULL, 'approved', FALSE, 'Release week'),
  ('kshitiz@gitgi.com',           '2026-12-19', 'planned', NULL,    NULL,    10,   'approved', FALSE, 'Year-end migration'),
  ('kshitiz@gitgi.com',           '2026-12-26', 'planned', NULL,    NULL,    8,    'pending',  FALSE, 'Year-end migration'),
  ('prayashjungkhadka@gmail.com', '2026-12-01', 'worked',  '18:00', '22:00', NULL, 'approved', FALSE, 'Analytics API'),
  ('prayashjungkhadka@gmail.com', '2026-12-03', 'worked',  '18:00', '21:30', NULL, 'approved', FALSE, 'Analytics API'),
  ('prayashjungkhadka@gmail.com', '2026-12-05', 'worked',  '10:00', '18:00', NULL, 'approved', FALSE, 'Database migration'),
  ('prayashjungkhadka@gmail.com', '2026-12-12', 'planned', NULL,    NULL,    10,   'approved', FALSE, 'Year-end migration'),
  ('prayashjungkhadka@gmail.com', '2026-12-19', 'planned', NULL,    NULL,    10,   'approved', FALSE, 'Year-end migration'),
  ('jasmine@gitgi.com',           '2026-12-05', 'worked',  '10:00', '14:00', NULL, 'approved', FALSE, 'Onboarding flow handoff'),
  ('madhu@gitgi.com',             '2026-12-28', 'planned', NULL,    NULL,    6,    'approved', FALSE, 'Month-end close'),
  ('pradhanrajat499@gmail.com',   '2026-12-11', 'planned', NULL,    NULL,    4,    'pending',  FALSE, 'Inbox feature'),
  ('dilip@gitgi.com',             '2026-12-05', 'worked',  '10:00', '13:00', NULL, 'rejected', FALSE, 'Newsletter');

-- ── 1. Clock sessions (no pauses) ──
INSERT INTO employee_daily_clock
  (employee_id, clock_date, clock_in, clock_out, clock_in_lat, clock_in_lng, clock_out_lat, clock_out_lng, clock_out_estimated, source)
SELECT e.id, o.work_date,
       CONVERT_TZ(TIMESTAMP(o.work_date, o.from_time), '+05:45', '+00:00'),
       CONVERT_TZ(TIMESTAMP(o.work_date, o.to_time),   '+05:45', '+00:00'),
       27.000002, 85.000002, 27.000002, 85.000002, FALSE, 'web'
FROM ot o JOIN employees e ON e.email = o.email
WHERE o.from_time IS NOT NULL;

-- ── 2. Requests ──
INSERT INTO overtime_requests
  (employee_id, work_date, request_type, hours, reason, status, reviewed_by, reviewed_at, approved_by_name, created_by)
SELECT e.id, o.work_date, o.request_type,
       IF(o.request_type = 'worked', ROUND(TIME_TO_SEC(TIMEDIFF(o.to_time, o.from_time)) / 1800) / 2, o.planned),
       o.reason, o.status,
       IF(o.status = 'pending', NULL, e.manager_id),
       CASE WHEN o.status = 'pending' THEN NULL
            WHEN o.request_type = 'worked' THEN TIMESTAMP(o.work_date + INTERVAL 1 DAY, '10:00:00')
            ELSE TIMESTAMP(o.work_date - INTERVAL 3 DAY, '10:00:00') END,
       'mock:reports-overtime', e.id
FROM ot o JOIN employees e ON e.email = o.email;

-- Worked requests claim their session.
INSERT INTO overtime_request_sessions (overtime_request_id, clock_id)
SELECT r.id, c.id
FROM ot o
JOIN employees e ON e.email = o.email
JOIN overtime_requests r ON r.employee_id = e.id AND r.work_date = o.work_date
 AND r.request_type = 'worked' AND r.approved_by_name = 'mock:reports-overtime'
JOIN employee_daily_clock c ON c.employee_id = e.id AND c.clock_date = o.work_date
 AND c.clock_in_lat = 27.000002 AND c.clock_in_lng = 85.000002
WHERE o.request_type = 'worked';

-- ── 3. Reconcile past planned requests ──
-- Clocked time that day (all sessions, minus pauses) beyond 8 h, capped at the plan.
DROP TEMPORARY TABLE IF EXISTS clocked;
CREATE TEMPORARY TABLE clocked AS
SELECT c.employee_id, c.clock_date,
       SUM(TIMESTAMPDIFF(SECOND, c.clock_in, c.clock_out))
         - COALESCE(SUM((SELECT SUM(TIMESTAMPDIFF(SECOND, p.pause, p.resume))
                         FROM employee_clock_pauses p WHERE p.clock_id = c.id)), 0) AS seconds
FROM employee_daily_clock c
WHERE c.clock_out IS NOT NULL
GROUP BY c.employee_id, c.clock_date;

UPDATE overtime_requests r
JOIN employees e ON e.id = r.employee_id
JOIN ot o ON o.email = e.email AND o.work_date = r.work_date AND o.request_type = 'planned' AND o.reconcile
JOIN clocked k ON k.employee_id = r.employee_id AND k.clock_date = r.work_date
SET r.actual_hours = LEAST(r.hours, ROUND(GREATEST(0, k.seconds - 8 * 3600) / 1800) / 2),
    r.reconciled_at = TIMESTAMP(r.work_date + INTERVAL 1 DAY, '11:00:00'),
    r.reconciled_by = e.manager_id
WHERE r.approved_by_name = 'mock:reports-overtime';

DROP TEMPORARY TABLE clocked;
DROP TEMPORARY TABLE ot;
