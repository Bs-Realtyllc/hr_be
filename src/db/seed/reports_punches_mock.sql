-- =============================================================
--  Mock clock-ins for Reports → Daily Punches (local dev only)
--
--  Adds employee_daily_clock shifts for 8 employees on every Sun–Fri from
--  2026-11-16 to 2026-12-03, with lunch pauses, varied start times (some
--  after 09:15), a split shift, an auto-closed (estimated) clock-out, and
--  one shift still open today (2026-12-04) for John Doe.
--
--  The rows are tagged by a made-up clock-in location (27.000001, 85.000001)
--  so they can be found and removed; pauses go with them (ON DELETE CASCADE).
--  Times below are written in Nepal time and stored as UTC (CONVERT_TZ), the
--  way the app reads them.
--
--  Safe to re-run: the tagged rows are deleted and re-inserted.
--
--  Run:  mysql -u <user> -p <db> < src/db/seed/reports_punches_mock.sql
--  Undo: DELETE FROM employee_daily_clock WHERE clock_in_lat = 27.000001 AND clock_in_lng = 85.000001;
-- =============================================================

DELETE FROM employee_daily_clock WHERE clock_in_lat = 27.000001 AND clock_in_lng = 85.000001;

-- Main shifts: one per person per working day (Saturday off).
-- Start/end minutes vary by person and day so some arrive late.
INSERT INTO employee_daily_clock
  (employee_id, clock_date, clock_in, clock_out, clock_in_lat, clock_in_lng, clock_out_lat, clock_out_lng, clock_out_estimated, source)
WITH RECURSIVE days AS (
  SELECT DATE('2026-11-16') AS d
  UNION ALL SELECT d + INTERVAL 1 DAY FROM days WHERE d < '2026-12-03'
)
SELECT e.id, days.d,
       CONVERT_TZ(TIMESTAMP(days.d, SEC_TO_TIME((8 * 60 + 45 + (e.id * 7 + DAY(days.d) * 3) % 45) * 60)), '+05:45', '+00:00'),
       CONVERT_TZ(TIMESTAMP(days.d, SEC_TO_TIME((17 * 60 + 30 + (e.id * 11 + DAY(days.d) * 5) % 60) * 60)), '+05:45', '+00:00'),
       27.000001, 85.000001, 27.000001, 85.000001, FALSE, 'web'
FROM days
JOIN employees e ON e.name IN ('Sita Karki', 'Aarav Sharma', 'John Doe', 'Priya Thapa',
                               'Ram Gurung', 'Maya Rai', 'Kiran Magar', 'Suman Adhikari')
WHERE DAYOFWEEK(days.d) <> 7
  -- a few days off so not every row is there
  AND NOT (e.name = 'Priya Thapa' AND days.d IN ('2026-11-20', '2026-11-27'))
  AND NOT (e.name = 'Ram Gurung' AND days.d = '2026-12-01');

-- Lunch pause in every main shift: 13:00 → 13:30–13:50.
INSERT INTO employee_clock_pauses (clock_id, pause, resume, reason, source)
SELECT c.id, CONVERT_TZ(TIMESTAMP(c.clock_date, '13:00:00'), '+05:45', '+00:00'),
       CONVERT_TZ(TIMESTAMP(c.clock_date, SEC_TO_TIME((13 * 60 + 30 + (c.employee_id * 3 + DAY(c.clock_date)) % 21) * 60)), '+05:45', '+00:00'),
       'Lunch', 'manual'
FROM employee_daily_clock c
WHERE c.clock_in_lat = 27.000001 AND c.clock_in_lng = 85.000001;

-- Split shift: Maya Rai comes back in the evening on 2026-12-02.
INSERT INTO employee_daily_clock
  (employee_id, clock_date, clock_in, clock_out, clock_in_lat, clock_in_lng, clock_out_lat, clock_out_lng, clock_out_estimated, source)
SELECT id, '2026-12-02', CONVERT_TZ('2026-12-02 19:00:00', '+05:45', '+00:00'), CONVERT_TZ('2026-12-02 21:15:00', '+05:45', '+00:00'), 27.000001, 85.000001, 27.000001, 85.000001, FALSE, 'web'
FROM employees WHERE name = 'Maya Rai';

-- Forgot to clock out: Kiran Magar's 2026-11-26 shift was closed by the auto-close job.
UPDATE employee_daily_clock c JOIN employees e ON e.id = c.employee_id
SET c.clock_out = CONVERT_TZ('2026-11-26 23:59:00', '+05:45', '+00:00'), c.clock_out_lat = NULL, c.clock_out_lng = NULL, c.clock_out_estimated = TRUE
WHERE e.name = 'Kiran Magar' AND c.clock_date = '2026-11-26'
  AND c.clock_in_lat = 27.000001 AND c.clock_in_lng = 85.000001;

-- Still clocked in today (only if John Doe has no other open shift).
INSERT INTO employee_daily_clock
  (employee_id, clock_date, clock_in, clock_out, clock_in_lat, clock_in_lng, clock_out_estimated, source)
SELECT e.id, '2026-12-04', CONVERT_TZ('2026-12-04 09:02:00', '+05:45', '+00:00'), NULL, 27.000001, 85.000001, FALSE, 'web'
FROM employees e
WHERE e.name = 'John Doe'
  AND NOT EXISTS (SELECT 1 FROM employee_daily_clock c WHERE c.employee_id = e.id AND c.clock_out IS NULL);
