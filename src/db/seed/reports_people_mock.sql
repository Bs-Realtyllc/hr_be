-- =============================================================
--  Mock joins and exits for the People reports (local dev only):
--  Department Breakdown, New Hires & Exits, Headcount, Tenure.
--
--  1. Start dates for active employees who have none (never overwrites
--     an existing start date). Spread over 2021–2026 so Tenure has every
--     band, and 8 people join during 2026 across departments.
--  2. Four former employees (email @mock-reports.local, status
--     'terminated') with a completed offboarding in 2026, so there are exits.
--
--  Safe to re-run.
--
--  Run:  mysql -u <user> -p <db> < src/db/seed/reports_people_mock.sql
--  Undo: DELETE FROM employees WHERE email LIKE '%@mock-reports.local';   -- offboardings cascade
--        UPDATE employees e JOIN (<the start-date list below>) s ON s.name = e.name
--          SET e.start_date = NULL WHERE e.start_date = s.start_date;
-- =============================================================

-- ── 1. Start dates ──
UPDATE employees e
JOIN (
            SELECT 'Admin'           AS name, '2021-02-01' AS start_date
  UNION ALL SELECT 'Sita Karki',      '2021-06-14'
  UNION ALL SELECT 'Bishal Sharma',   '2022-01-10'
  UNION ALL SELECT 'Anita Joshi',     '2022-03-01'
  UNION ALL SELECT 'Aarav Sharma',    '2022-08-15'
  UNION ALL SELECT 'Deepak Bhandari', '2023-02-20'
  UNION ALL SELECT 'Rohan KC',        '2023-05-02'
  UNION ALL SELECT 'John Doe',        '2023-09-04'
  UNION ALL SELECT 'Nisha Shrestha',  '2024-01-15'
  UNION ALL SELECT 'Maya Rai',        '2024-07-01'
  UNION ALL SELECT 'Suman Adhikari',  '2025-11-03'
  -- Joined during 2026
  UNION ALL SELECT 'Priya Thapa',     '2026-01-12'
  UNION ALL SELECT 'Rekha Tamang',    '2026-02-16'
  UNION ALL SELECT 'Kiran Magar',     '2026-04-06'
  UNION ALL SELECT 'Pooja Basnet',    '2026-05-18'
  UNION ALL SELECT 'Asha Poudel',     '2026-07-20'
  UNION ALL SELECT 'Sanjay Lama',     '2026-08-24'
  UNION ALL SELECT 'Bikash Thapa',    '2026-09-14'
  UNION ALL SELECT 'Ram Gurung',      '2026-11-02'
) s ON s.name = e.name
SET e.start_date = s.start_date
WHERE e.start_date IS NULL;

-- ── 2. Former employees with completed offboardings ──
DELETE FROM employees WHERE email LIKE '%@mock-reports.local';

INSERT INTO employees (name, email, role, status, start_date, department_id)
SELECT f.name, f.email, 'employee', 'terminated', f.start_date, d.id
FROM (
            SELECT 'Sujan Rai' AS name, 'sujan.rai@mock-reports.local' AS email, '2023-04-10' AS start_date, 'IT' AS dept
  UNION ALL SELECT 'Manisha KC',     'manisha.kc@mock-reports.local',     '2024-02-05', 'Sales'
  UNION ALL SELECT 'Prakash Dahal',  'prakash.dahal@mock-reports.local',  '2022-11-21', 'Marketing'
  UNION ALL SELECT 'Sabina Gurung',  'sabina.gurung@mock-reports.local',  '2025-06-02', 'IT'
) f
JOIN departments d ON d.name = f.dept;

INSERT INTO employee_offboarding (emp_id, exit_type, notice_date, last_working_day, previous_status, status)
SELECT e.id, o.exit_type, o.notice_date, o.last_working_day, 'active', 'completed'
FROM (
            SELECT 'sujan.rai@mock-reports.local' AS email, 'resignation' AS exit_type, '2026-02-15' AS notice_date, '2026-03-15' AS last_working_day
  UNION ALL SELECT 'manisha.kc@mock-reports.local',    'resignation',     '2026-05-01', '2026-05-31'
  UNION ALL SELECT 'prakash.dahal@mock-reports.local', 'termination',     '2026-08-20', '2026-09-05'
  UNION ALL SELECT 'sabina.gurung@mock-reports.local', 'end_of_contract', '2026-10-15', '2026-11-14'
) o
JOIN employees e ON e.email = o.email;
