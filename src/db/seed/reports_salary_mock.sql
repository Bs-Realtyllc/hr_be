-- =============================================================
--  Mock payroll data for the Reports → Salary Sheet (local dev only)
--
--  Adds, never overwrites:
--    1. A current monthly salary (employee_compensation_history) for every
--       active employee below who has no open salary row yet.
--    2. Overtime pay and leave deductions (payroll_adjustments) for
--       Nov + Dec 2026, tagged notes = 'mock:reports-salary-sheet'.
--
--  Safe to re-run: salaries are skipped when one exists, and the tagged
--  adjustments are deleted and re-inserted.
--
--  Run:  mysql -u <user> -p <db> < src/db/seed/reports_salary_mock.sql
--  Undo: DELETE FROM payroll_adjustments WHERE notes = 'mock:reports-salary-sheet';
--        DELETE FROM employee_compensation_history WHERE change_reason = 'mock:reports-salary-sheet';
-- =============================================================

-- ── 1. Salaries (NPR per month) ──
INSERT INTO employee_compensation_history (employee_id, salary, pay_frequency, effective_from, change_reason)
SELECT e.id, s.salary, 'monthly', '2026-01-01', 'mock:reports-salary-sheet'
FROM (
            SELECT 'Admin'           AS name, 350000 AS salary
  UNION ALL SELECT 'Sita Karki',      240000
  UNION ALL SELECT 'Aarav Sharma',    210000
  UNION ALL SELECT 'John Doe',        165000
  UNION ALL SELECT 'Priya Thapa',     110000
  UNION ALL SELECT 'Kshitiz Gajurel', 120000
  UNION ALL SELECT 'Nisha Shrestha',  150000
  UNION ALL SELECT 'Kiran Magar',      85000
  UNION ALL SELECT 'Bishal Sharma',   180000
  UNION ALL SELECT 'Maya Rai',         75000
  UNION ALL SELECT 'Suman Adhikari',   70000
  UNION ALL SELECT 'Anita Joshi',     160000
  UNION ALL SELECT 'Rekha Tamang',     65000
  UNION ALL SELECT 'Rohan KC',        145000
  UNION ALL SELECT 'Pooja Basnet',     72000
  UNION ALL SELECT 'Sanjay Lama',      68000
  UNION ALL SELECT 'Deepak Bhandari', 155000
  UNION ALL SELECT 'Asha Poudel',      60000
  UNION ALL SELECT 'Bikash Thapa',     45000
  UNION ALL SELECT 'Ram Gurung',       20000
  UNION ALL SELECT 'test',             15000
) s
JOIN employees e ON e.name = s.name AND e.status NOT IN ('onboarding', 'terminated')
WHERE NOT EXISTS (
  SELECT 1 FROM employee_compensation_history ch
  WHERE ch.employee_id = e.id AND ch.effective_to IS NULL
);

-- ── 2. Overtime pay and leave deductions ──
DELETE FROM payroll_adjustments WHERE notes = 'mock:reports-salary-sheet';

INSERT INTO payroll_adjustments (employee_id, type, title, amount, year, month, notes)
SELECT e.id, a.type, a.title, a.amount, 2026, a.month, 'mock:reports-salary-sheet'
FROM (
  -- December 2026 (the Salary Sheet's default month)
            SELECT 'John Doe'        AS name, 'overtime_pay'    AS type, 'Overtime — release week'              AS title,  12500 AS amount, 12 AS month
  UNION ALL SELECT 'Priya Thapa',     'overtime_pay',    'Overtime — sprint deadline',              8400, 12
  UNION ALL SELECT 'Kshitiz Gajurel', 'overtime_pay',    'Overtime — production hotfix',            9600, 12
  UNION ALL SELECT 'Kiran Magar',     'overtime_pay',    'Overtime — regression testing',           6200, 12
  UNION ALL SELECT 'Suman Adhikari',  'overtime_pay',    'Overtime — month-end payroll',            5100, 12
  UNION ALL SELECT 'Bikash Thapa',    'leave_deduction', 'Leave Deduction — 2 day(s) beyond balance', -4300, 12
  UNION ALL SELECT 'Sanjay Lama',     'leave_deduction', 'Leave Deduction — 1 day(s) beyond balance', -3250, 12
  UNION ALL SELECT 'Rekha Tamang',    'leave_deduction', 'Leave Deduction — 3 day(s) beyond balance', -9300, 12
  -- November 2026 (so switching months shows different numbers)
  UNION ALL SELECT 'John Doe',        'overtime_pay',    'Overtime — client demo',                  7800, 11
  UNION ALL SELECT 'Aarav Sharma',    'overtime_pay',    'Overtime — on-call weekend',             10400, 11
  UNION ALL SELECT 'Asha Poudel',     'overtime_pay',    'Overtime — quarter-end sales push',       4600, 11
  UNION ALL SELECT 'Maya Rai',        'leave_deduction', 'Leave Deduction — 1 day(s) beyond balance', -3600, 11
  UNION ALL SELECT 'Pooja Basnet',    'leave_deduction', 'Leave Deduction — 2 day(s) beyond balance', -6900, 11
) a
JOIN employees e ON e.name = a.name AND e.status NOT IN ('onboarding', 'terminated');
