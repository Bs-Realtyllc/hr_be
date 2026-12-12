-- =============================================================
--  Mock exits for the People reports (local dev only):
--  Department Breakdown, New Hires & Exits, Headcount, Tenure.
--
--  Start dates come from team_roster.sql (run it first). This adds four
--  former employees (email @mock-reports.local, status 'terminated') with a
--  completed offboarding in 2026, so there are exits.
--
--  Safe to re-run.
--
--  Run:  mysql -u <user> -p <db> < src/db/seed/reports_people_mock.sql
--  Undo: DELETE FROM employees WHERE email LIKE '%@mock-reports.local';   -- offboardings cascade
-- =============================================================

DELETE FROM employees WHERE email LIKE '%@mock-reports.local';

INSERT INTO employees (name, email, role, status, start_date, department_id)
SELECT f.name, f.email, 'employee', 'terminated', f.start_date, d.id
FROM (
            SELECT 'Sujan Rai' AS name, 'sujan.rai@mock-reports.local' AS email, '2023-04-10' AS start_date, 'Engineering' AS dept
  UNION ALL SELECT 'Manisha KC',     'manisha.kc@mock-reports.local',     '2024-02-05', 'Design'
  UNION ALL SELECT 'Prakash Dahal',  'prakash.dahal@mock-reports.local',  '2022-11-21', 'Operations'
  UNION ALL SELECT 'Sabina Gurung',  'sabina.gurung@mock-reports.local',  '2025-06-02', 'Engineering'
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
