-- =============================================================
--  Mock genders and 2026 leave balances for Reports → Leave Balance
--  (local dev only)
--
--  1. Sets a gender on the mock employees below whose gender is blank, so
--     the report can hide maternity for men and paternity for women.
--     Anyone not listed keeps a blank gender and sees both columns.
--  2. Adds 2026 leave_balances with some days taken. Default allotments
--     (sick 12, bereavement 3, maternity 60, paternity 30). Rows that
--     already exist are left alone (INSERT IGNORE on the unique key).
--
--  Run:  mysql -u <user> -p <db> < src/db/seed/reports_leave_mock.sql
--  Undo: DELETE lb FROM leave_balances lb JOIN employees e ON e.id = lb.employee_id
--          WHERE lb.year = 2026 AND e.name IN (<the names in section 2>);
--        UPDATE employees SET gender = NULL WHERE name IN (<the names in section 1>);
-- =============================================================

-- ── 1. Genders (only where blank) ──
UPDATE employees e
JOIN (
            SELECT 'Sita Karki' AS name, 'female' AS gender
  UNION ALL SELECT 'Aarav Sharma',    'male'
  UNION ALL SELECT 'John Doe',        'male'
  UNION ALL SELECT 'Priya Thapa',     'female'
  UNION ALL SELECT 'Ram Gurung',      'male'
  UNION ALL SELECT 'Nisha Shrestha',  'female'
  UNION ALL SELECT 'Kiran Magar',     'male'
  UNION ALL SELECT 'Bishal Sharma',   'male'
  UNION ALL SELECT 'Maya Rai',        'female'
  UNION ALL SELECT 'Suman Adhikari',  'male'
  UNION ALL SELECT 'Anita Joshi',     'female'
  UNION ALL SELECT 'Rekha Tamang',    'female'
  UNION ALL SELECT 'Rohan KC',        'male'
  UNION ALL SELECT 'Pooja Basnet',    'female'
  UNION ALL SELECT 'Sanjay Lama',     'male'
  UNION ALL SELECT 'Deepak Bhandari', 'male'
  UNION ALL SELECT 'Asha Poudel',     'female'
  UNION ALL SELECT 'Bikash Thapa',    'male'
) g ON g.name = e.name
SET e.gender = g.gender
WHERE e.gender IS NULL;

-- ── 2. 2026 balances with days taken ──
INSERT IGNORE INTO leave_balances (employee_id, leave_type, total, taken, year)
SELECT e.id, t.leave_type,
       CASE t.leave_type WHEN 'sick' THEN 12 WHEN 'bereavement' THEN 3 WHEN 'maternity' THEN 60 ELSE 30 END,
       t.taken, 2026
FROM (
            SELECT 'John Doe' AS name, 'sick' AS leave_type, 4 AS taken
  UNION ALL SELECT 'Priya Thapa',     'sick',         2
  UNION ALL SELECT 'Kiran Magar',     'sick',         6
  UNION ALL SELECT 'Maya Rai',        'sick',         3
  UNION ALL SELECT 'Maya Rai',        'bereavement',  3
  UNION ALL SELECT 'Suman Adhikari',  'sick',         9
  UNION ALL SELECT 'Rekha Tamang',    'sick',        12
  UNION ALL SELECT 'Pooja Basnet',    'sick',         1
  UNION ALL SELECT 'Pooja Basnet',    'maternity',   45
  UNION ALL SELECT 'Rohan KC',        'paternity',   15
  UNION ALL SELECT 'Sanjay Lama',     'sick',         5
  UNION ALL SELECT 'Asha Poudel',     'sick',         7
  UNION ALL SELECT 'Bikash Thapa',    'sick',        11
  UNION ALL SELECT 'Aarav Sharma',    'bereavement',  2
) t
JOIN employees e ON e.name = t.name AND e.status NOT IN ('onboarding', 'terminated');
