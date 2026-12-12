-- =============================================================
--  Mock clock-ins for Reports → Daily Punches and
--  Attendance Summary (local dev only)
--
--  Run reports_leave_mock.sql first: approved leave days are skipped here.
--
--  1. employee_daily_clock shifts for every active employee on every
--     working day from 2026-11-01 to 2026-12-04: weekly off days, holidays,
--     days before their start date and approved leave days are skipped.
--     Each person misses some days at their own rate, so a few fall below
--     the 85% attendance line. Start times vary (some after 09:15).
--  2. Lunch pauses, a split shift and an auto-closed (estimated) clock-out.
--
--  Late counts need company_settings.work_start (09:00 + 15 min grace);
--  while it is empty the report shows 0 late.
--
--  Clock rows are tagged by a made-up clock-in location (27.000001, 85.000001)
--  so they can be found and removed; pauses go with them (ON DELETE CASCADE).
--  Times below are written in Nepal time and stored as UTC (CONVERT_TZ), the
--  way the app reads them. Keyed by employee email (two people are named
--  Riya Sunar).
--
--  Safe to re-run: the tagged rows are deleted and re-inserted.
--
--  Run:  mysql -u <user> -p <db> < src/db/seed/reports_punches_mock.sql
--  Undo: DELETE FROM employee_daily_clock WHERE clock_in_lat = 27.000001 AND clock_in_lng = 85.000001;
-- =============================================================

-- ── 1. Shifts ──
DELETE FROM employee_daily_clock WHERE clock_in_lat = 27.000001 AND clock_in_lng = 85.000001;

-- Share of working days each person misses (%); anyone not listed misses 3%.
DROP TEMPORARY TABLE IF EXISTS absence_rate;
CREATE TEMPORARY TABLE absence_rate (email VARCHAR(255) PRIMARY KEY, pct INT);
INSERT INTO absence_rate VALUES
  ('premkathayat13@gmail.com', 30),   -- well below 85%
  ('prem@gitgi.com',           22),   -- below 85%
  ('t6270669@gmail.com',       20),   -- below 85%
  ('nirdeshika@gitgi.com',     10),
  ('apekchhapoudel5@gmail.com', 8),
  ('bal@gitgi.com',             0),
  ('rama@gitgi.com',            0);

INSERT INTO employee_daily_clock
  (employee_id, clock_date, clock_in, clock_out, clock_in_lat, clock_in_lng, clock_out_lat, clock_out_lng, clock_out_estimated, source)
WITH RECURSIVE days AS (
  SELECT DATE('2026-11-01') AS d
  UNION ALL SELECT d + INTERVAL 1 DAY FROM days WHERE d < '2026-12-04'
)
SELECT e.id, days.d,
       CONVERT_TZ(TIMESTAMP(days.d, SEC_TO_TIME((8 * 60 + 45 + (e.id * 7 + DAY(days.d) * 3) % 45) * 60)), '+05:45', '+00:00'),
       CONVERT_TZ(TIMESTAMP(days.d, SEC_TO_TIME((17 * 60 + 30 + (e.id * 11 + DAY(days.d) * 5) % 60) * 60)), '+05:45', '+00:00'),
       27.000001, 85.000001, 27.000001, 85.000001, FALSE, 'web'
FROM days
JOIN employees e ON e.status = 'active'
LEFT JOIN absence_rate a ON a.email = e.email
WHERE DAYOFWEEK(days.d) <> 7                                             -- Saturday off
  AND days.d NOT IN (SELECT holiday_date FROM holidays)
  AND (e.start_date IS NULL OR days.d >= e.start_date)
  AND NOT EXISTS (SELECT 1 FROM leave_requests l
                  WHERE l.employee_id = e.id AND l.status = 'approved'
                    AND days.d BETWEEN l.start_date AND l.end_date)
  AND (e.id * 37 + TO_DAYS(days.d) * 17) % 100 >= COALESCE(a.pct, 3);   -- missed days

DROP TEMPORARY TABLE absence_rate;

-- ── 2. Pauses and special cases ──
-- Lunch pause in every shift: 13:00 → 13:30–13:50.
INSERT INTO employee_clock_pauses (clock_id, pause, resume, reason, source)
SELECT c.id, CONVERT_TZ(TIMESTAMP(c.clock_date, '13:00:00'), '+05:45', '+00:00'),
       CONVERT_TZ(TIMESTAMP(c.clock_date, SEC_TO_TIME((13 * 60 + 30 + (c.employee_id * 3 + DAY(c.clock_date)) % 21) * 60)), '+05:45', '+00:00'),
       'Lunch', 'manual'
FROM employee_daily_clock c
WHERE c.clock_in_lat = 27.000001 AND c.clock_in_lng = 85.000001;

-- Split shift: Jasmine Timilsina comes back in the evening on 2026-12-02.
INSERT INTO employee_daily_clock
  (employee_id, clock_date, clock_in, clock_out, clock_in_lat, clock_in_lng, clock_out_lat, clock_out_lng, clock_out_estimated, source)
SELECT id, '2026-12-02', CONVERT_TZ('2026-12-02 19:00:00', '+05:45', '+00:00'), CONVERT_TZ('2026-12-02 21:15:00', '+05:45', '+00:00'), 27.000001, 85.000001, 27.000001, 85.000001, FALSE, 'web'
FROM employees WHERE email = 'jasmine@gitgi.com';

-- Forgot to clock out: Nirdeshika Chuhan's 2026-11-26 shift was closed by the auto-close job.
UPDATE employee_daily_clock c JOIN employees e ON e.id = c.employee_id
SET c.clock_out = CONVERT_TZ('2026-11-26 23:59:00', '+05:45', '+00:00'), c.clock_out_lat = NULL, c.clock_out_lng = NULL, c.clock_out_estimated = TRUE
WHERE e.email = 'nirdeshika@gitgi.com' AND c.clock_date = '2026-11-26'
  AND c.clock_in_lat = 27.000001 AND c.clock_in_lng = 85.000001;
