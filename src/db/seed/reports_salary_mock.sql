-- =============================================================
--  Mock payroll data for Reports → Salary Sheet (local dev only)
--
--  Run after reports_leave_mock.sql and reports_overtime_mock.sql:
--
--    1. A monthly salary (employee_compensation_history) for every active
--       employee, by role. Replaces earlier mock salaries; never touches
--       a salary someone set in the app.
--    2. Overtime pay (payroll_adjustments) for every approved mock overtime
--       request, the way the app pays it: monthly salary ÷ 26 days ÷ 8 h
--       × 1.5 per hour, for the reconciled actual hours where there are
--       some, else the requested hours (planned requests not yet
--       reconciled are not paid). The rates are also stored on the request.
--    3. Leave deductions for mock leave days beyond the balance
--       (leave_requests.unpaid_days): monthly salary ÷ 26 per day, in the
--       leave's start month.
--
--  Adjustments are tagged with notes ending ' [mock]'. Keyed by employee
--  email (two people are named Riya Sunar).
--
--  Safe to re-run: the mock rows are deleted and re-inserted.
--
--  Run:  mysql -u <user> -p <db> < src/db/seed/reports_salary_mock.sql
--  Undo: DELETE FROM payroll_adjustments WHERE notes LIKE '% [mock]';
--        DELETE FROM employee_compensation_history WHERE change_reason = 'mock:reports-salary-sheet';
-- =============================================================

-- ── 1. Salaries (NPR per month) ──
DELETE FROM employee_compensation_history WHERE change_reason = 'mock:reports-salary-sheet';

INSERT INTO employee_compensation_history (employee_id, salary, pay_frequency, effective_from, change_reason)
SELECT e.id, s.salary, 'monthly', '2026-01-01', 'mock:reports-salary-sheet'
FROM (
            SELECT 'bal@gitgi.com' AS email, 350000 AS salary   -- CEO
  UNION ALL SELECT 'ramchandra@gitgi.com',          280000          -- CTO
  UNION ALL SELECT 'madhu@gitgi.com',               260000          -- CFO
  UNION ALL SELECT 'dilip@gitgi.com',               250000          -- CMO
  UNION ALL SELECT 'kshitiz@gitgi.com',             180000          -- Project Engineer (lead)
  UNION ALL SELECT 'sunarriya45@gmail.com',         130000          -- Product Designer
  UNION ALL SELECT 'rama@gitgi.com',                120000          -- Frontend Engineer
  UNION ALL SELECT 'prayashjungkhadka@gmail.com',   115000          -- Backend Engineer
  UNION ALL SELECT 'archana@gitgi.com',             110000          -- Mobile App Developer
  UNION ALL SELECT 'riyasunar207@gmail.com',         95000          -- UI/UX Designer
  UNION ALL SELECT 'admin.hr@bsrealtyllc.com',       70000          -- HR Admin
  UNION ALL SELECT 'bhattarai.bijaya16@gmail.com',   60000
  UNION ALL SELECT 't6270669@gmail.com',             50000
  UNION ALL SELECT 'premkathayat13@gmail.com',       40000
  UNION ALL SELECT 'pradhanrajat499@gmail.com',      30000          -- interns
  UNION ALL SELECT 'prem@gitgi.com',                 25000
  UNION ALL SELECT 'nirdeshika@gitgi.com',           25000
  UNION ALL SELECT 'jasmine@gitgi.com',              25000
  UNION ALL SELECT 'apekchhapoudel5@gmail.com',      25000
  UNION ALL SELECT 'apekchhapoudel@gmail.com',       22000
) s
JOIN employees e ON e.email = s.email AND e.status NOT IN ('onboarding', 'terminated')
WHERE NOT EXISTS (
  SELECT 1 FROM employee_compensation_history ch
  WHERE ch.employee_id = e.id AND ch.effective_to IS NULL
);

-- Each active employee's current salary, for the sections below.
DROP TEMPORARY TABLE IF EXISTS pay;
CREATE TEMPORARY TABLE pay AS
SELECT ch.employee_id,
       ROUND(ch.salary / 26, 2)         AS daily_rate,
       ROUND(ch.salary / 208, 2)        AS hourly_rate,
       ROUND(ch.salary / 208 * 1.5, 2)  AS overtime_rate,
       ch.salary / 208 * 1.5            AS overtime_rate_exact,
       ch.salary / 26                   AS daily_rate_exact
FROM employee_compensation_history ch
WHERE ch.effective_to IS NULL;

DELETE FROM payroll_adjustments WHERE notes LIKE '% [mock]' OR notes = 'mock:reports-salary-sheet';

-- ── 2. Overtime pay ──
UPDATE overtime_requests o
JOIN pay p ON p.employee_id = o.employee_id
SET o.hourly_rate = p.hourly_rate,
    o.overtime_rate = p.overtime_rate,
    o.amount = ROUND(p.overtime_rate_exact * COALESCE(o.actual_hours, o.hours), 2)
WHERE o.approved_by_name = 'mock:reports-overtime' AND o.status = 'approved'
  AND (o.request_type = 'worked' OR o.actual_hours IS NOT NULL);

INSERT INTO payroll_adjustments (employee_id, type, title, amount, year, month, reference_type, reference_id, notes)
SELECT o.employee_id, 'overtime_pay',
       IF(o.actual_hours IS NULL,
          CONCAT('Overtime Pay — ', o.hours + 0e0, 'h @ 150% rate (General duties)'),
          CONCAT('Overtime Pay — ', o.actual_hours + 0e0, 'h @ 150% rate (General duties) — reconciled from ', o.hours + 0e0, 'h planned')),
       o.amount, YEAR(o.work_date), MONTH(o.work_date), 'overtime_request', o.id,
       CONCAT('Hourly rate Rs. ', p.hourly_rate, ' × 1.5 = Rs. ', p.overtime_rate, '/hr [mock]')
FROM overtime_requests o
JOIN pay p ON p.employee_id = o.employee_id
WHERE o.approved_by_name = 'mock:reports-overtime' AND o.status = 'approved'
  AND (o.request_type = 'worked' OR o.actual_hours IS NOT NULL);

-- ── 3. Leave deductions ──
INSERT INTO payroll_adjustments (employee_id, type, title, amount, year, month, reference_type, reference_id, notes)
SELECT l.employee_id, 'leave_deduction',
       CONCAT('Leave Deduction — ', l.unpaid_days + 0e0, ' day(s) beyond Paid Leave balance'),
       -ROUND(p.daily_rate_exact * l.unpaid_days, 2),
       YEAR(l.start_date), MONTH(l.start_date), 'leave_request', l.id,
       CONCAT('Daily rate Rs. ', p.daily_rate, ' × ', l.unpaid_days + 0e0, ' day(s) beyond Paid Leave balance [mock]')
FROM leave_requests l
JOIN pay p ON p.employee_id = l.employee_id
WHERE l.reason LIKE '[mock]%' AND l.status = 'approved' AND l.unpaid_days > 0;

DROP TEMPORARY TABLE pay;
