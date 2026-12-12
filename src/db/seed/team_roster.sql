-- =============================================================
--  The real team roster (local dev only).
--
--  Replaces every employee (and, through ON DELETE CASCADE / SET NULL,
--  their attendance, leave, payroll, reviews, …) with the 20 people below,
--  and replaces departments and designations with the ones they use.
--  Start dates are the 1st of the month shown in the directory.
--
--  Every account gets the password of admin@gitgi.com (or, on a re-run,
--  of bal@gitgi.com).
--
--  Run:  mysql -u <user> -p <db> < src/db/seed/team_roster.sql
--  Then: the reports_*_mock.sql seeds, for report history.
--  Undo: restore a mysqldump taken before running it.
-- =============================================================

SET @pw = COALESCE(
  (SELECT password_hash FROM employees WHERE email = 'admin@gitgi.com'),
  (SELECT password_hash FROM employees WHERE email = 'bal@gitgi.com')
);

-- Stop here if there is no password to copy (would create accounts nobody can log in to).
SELECT IF(@pw IS NULL, 1 / 0, 'ok') AS password_found;

DROP TEMPORARY TABLE IF EXISTS roster;
CREATE TEMPORARY TABLE roster (
  email       VARCHAR(255) PRIMARY KEY,
  name        VARCHAR(255),
  designation VARCHAR(100),
  role        VARCHAR(20),
  department  VARCHAR(100),
  manager     VARCHAR(255),
  start_date  DATE
);

INSERT INTO roster VALUES
  -- Management
  ('bal@gitgi.com',                'Bal Khadka',          'Chief Executive Officer',  'admin',    'Management',  NULL,                        '2019-01-01'),
  ('madhu@gitgi.com',              'Madhu Sudan Neupane', 'Chief Financial Officer',  'admin',    'Management',  NULL,                        '2019-01-01'),
  -- Design
  ('apekchhapoudel5@gmail.com',    'Apekchha',            'UI/UX Intern',             'admin',    'Design',      'riyasunar207@gmail.com',    '2026-07-01'),
  ('apekchhapoudel@gmail.com',     'Apekchha Poudel',     'UI/UX',                    'intern',   'Design',      'riyasunar207@gmail.com',    '2026-09-01'),
  ('jasmine@gitgi.com',            'Jasmine Timilsina',   'UI/UX Intern',             'intern',   'Design',      'riyasunar207@gmail.com',    '2026-07-01'),
  ('sunarriya45@gmail.com',        'Riya Sunar',          'Product Designer',         'admin',    'Design',      NULL,                        '2026-09-01'),
  ('riyasunar207@gmail.com',       'Riya Sunar',          'UI/UX Designer',           'employee', 'Design',      'kshitiz@gitgi.com',         '2023-08-01'),
  -- Engineering
  ('archana@gitgi.com',            'Archana Acharya',     'Mobile App Developer',     'employee', 'Engineering', 'kshitiz@gitgi.com',         '2023-06-01'),
  ('kshitiz@gitgi.com',            'Kshitiz Gajurel',     'Project Engineer',         'lead',     'Engineering', 'ramchandra@gitgi.com',      '2022-07-01'),
  ('nirdeshika@gitgi.com',         'Nirdeshika Chuhan',   'Mobile App Intern',        'intern',   'Engineering', 'archana@gitgi.com',         '2026-07-01'),
  ('prayashjungkhadka@gmail.com',  'Prayash Jung Khadka', 'Backend Engineer',         'employee', 'Engineering', 'kshitiz@gitgi.com',         '2023-04-01'),
  ('prem@gitgi.com',               'Prem Kathayat',       'Frontend Intern',          'employee', 'Engineering', 'rama@gitgi.com',            '2026-07-01'),
  ('pradhanrajat499@gmail.com',    'Rajat Pradhans',      'Full Stack Intern',        'employee', 'Engineering', 'kshitiz@gitgi.com',         '2026-07-01'),
  ('rama@gitgi.com',               'Rama Bhattarai',      'Frontend Engineer',        'employee', 'Engineering', 'kshitiz@gitgi.com',         '2023-02-01'),
  ('ramchandra@gitgi.com',         'RamChandra Thapa',    'Chief Technology Officer', 'admin',    'Engineering', NULL,                        '2019-02-01'),
  -- Operations
  ('dilip@gitgi.com',              'Dilip Khawas',        'Chief Marketing Officer',  'admin',    'Operations',  NULL,                        '2019-03-01'),
  -- Unassigned
  ('bhattarai.bijaya16@gmail.com', 'Bijaya Bhattarai',    NULL,                       'employee', NULL,          't6270669@gmail.com',        NULL),
  ('t6270669@gmail.com',           'For testing',         NULL,                       'admin',    NULL,          NULL,                        '2026-11-01'),
  ('admin.hr@bsrealtyllc.com',     'HR Admin',            NULL,                       'admin',    NULL,          NULL,                        NULL),
  ('premkathayat13@gmail.com',     'Prem',                NULL,                       'admin',    NULL,          NULL,                        NULL);

-- ── 1. Remove everyone (dependent rows cascade or are set to NULL) ──
DELETE FROM employees;
-- Tax profiles are keyed by PAN, not by employee.
DELETE FROM employee_tax_profiles;

-- ── 2. Departments and designations ──
DELETE FROM designations;
DELETE FROM departments;

INSERT INTO departments (name)
SELECT DISTINCT department FROM roster WHERE department IS NOT NULL;

INSERT INTO designations (title, department_id)
SELECT r.designation, MIN(d.id)
FROM roster r
LEFT JOIN departments d ON d.name = r.department
WHERE r.designation IS NOT NULL
GROUP BY r.designation;

-- ── 3. People ──
INSERT INTO employees
  (name, email, role, status, password_hash, start_date, department_id, designation_id,
   leave_policy_accepted, leave_policy_accepted_at, welcome_seen_at, two_factor_prompt_dismissed_at)
SELECT r.name, r.email, r.role, 'active', @pw, r.start_date, d.id, g.id,
       1, NOW(), NOW(), NOW()
FROM roster r
LEFT JOIN departments  d ON d.name  = r.department
LEFT JOIN designations g ON g.title = r.designation;

UPDATE employees e
JOIN roster r ON r.email = e.email
JOIN employees m ON m.email = r.manager
SET e.manager_id = m.id;

DROP TEMPORARY TABLE roster;
