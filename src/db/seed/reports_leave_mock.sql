-- =============================================================
--  Mock 2026 leave for Reports → Leave Balance and the monthly leave
--  report (local dev only). Run before reports_punches_mock.sql, which
--  skips clock-ins on these leave days.
--
--  1. Leave requests through 2026, tagged with a reason starting '[mock]':
--     approved Paid Leave (sick) and bereavement, plus one pending. All on
--     Sun–Fri working days (not Saturdays or holidays), after each
--     person's start date, so days = end − start + 1. Two leaves go past
--     the balance; their extra days are marked unpaid (unpaid_days).
--  2. 2026 Paid Leave balances (12 days, the Leave Policy's yearly
--     allotment) for every active employee, with taken = their approved
--     Paid Leave days above (unpaid days included, as the app counts them).
--     Usage ranges from none to past the full 12.
--
--  Genders are not set, so maternity/paternity apply to everyone.
--  Keyed by employee email (two people are named Riya Sunar).
--
--  Safe to re-run.
--
--  Run:  mysql -u <user> -p <db> < src/db/seed/reports_leave_mock.sql
--  Undo: DELETE FROM leave_requests WHERE reason LIKE '[mock]%';
--        DELETE FROM leave_balances WHERE year = 2026;   -- recreated by the app on next view
-- =============================================================

-- ── 1. Leave requests ──
DELETE FROM leave_requests WHERE reason LIKE '[mock]%';

INSERT INTO leave_requests (employee_id, leave_type, start_date, end_date, reason, status, reviewed_by, reviewed_at, unpaid_days)
SELECT e.id, l.leave_type, l.start_date, l.end_date, CONCAT('[mock] ', l.reason), l.status,
       IF(l.status = 'approved', m.id, NULL),
       IF(l.status = 'approved', CONCAT(l.start_date - INTERVAL 1 DAY, ' 10:00:00'), NULL),
       l.unpaid
FROM (
            SELECT 'rama@gitgi.com' AS email, 'sick' AS leave_type, '2026-02-16' AS start_date, '2026-02-17' AS end_date, 'Fever' AS reason, 'approved' AS status, 0 AS unpaid
  UNION ALL SELECT 'rama@gitgi.com',               'sick',        '2026-06-10', '2026-06-10', 'Doctor appointment', 'approved', 0
  UNION ALL SELECT 'rama@gitgi.com',               'sick',        '2026-09-21', '2026-09-21', 'Migraine',           'approved', 0
  UNION ALL SELECT 'kshitiz@gitgi.com',            'sick',        '2026-04-14', '2026-04-14', 'Unwell',             'approved', 0
  UNION ALL SELECT 'kshitiz@gitgi.com',            'bereavement', '2026-11-18', '2026-11-19', 'Family bereavement', 'approved', 0
  UNION ALL SELECT 'archana@gitgi.com',            'sick',        '2026-03-09', '2026-03-10', 'Flu',                'approved', 0
  UNION ALL SELECT 'archana@gitgi.com',            'sick',        '2026-08-05', '2026-08-05', 'Unwell',             'approved', 0
  UNION ALL SELECT 'archana@gitgi.com',            'sick',        '2026-12-01', '2026-12-01', 'Doctor appointment', 'approved', 0
  UNION ALL SELECT 'prayashjungkhadka@gmail.com',  'sick',        '2026-01-19', '2026-01-21', 'Viral fever',        'approved', 0
  UNION ALL SELECT 'prayashjungkhadka@gmail.com',  'sick',        '2026-07-15', '2026-07-15', 'Unwell',             'approved', 0
  UNION ALL SELECT 'ramchandra@gitgi.com',         'sick',        '2026-05-04', '2026-05-04', 'Unwell',             'approved', 0
  UNION ALL SELECT 'madhu@gitgi.com',              'sick',        '2026-10-12', '2026-10-13', 'Flu',                'approved', 0
  UNION ALL SELECT 'dilip@gitgi.com',              'sick',        '2026-03-23', '2026-03-25', 'Viral fever',        'approved', 0
  UNION ALL SELECT 'dilip@gitgi.com',              'sick',        '2026-08-17', '2026-08-17', 'Doctor appointment', 'approved', 0
  UNION ALL SELECT 'riyasunar207@gmail.com',       'sick',        '2026-02-04', '2026-02-04', 'Unwell',             'approved', 0
  UNION ALL SELECT 'riyasunar207@gmail.com',       'sick',        '2026-06-22', '2026-06-24', 'Flu',                'approved', 0
  UNION ALL SELECT 'riyasunar207@gmail.com',       'sick',        '2026-10-28', '2026-10-28', 'Migraine',           'approved', 0
  UNION ALL SELECT 'sunarriya45@gmail.com',        'sick',        '2026-10-21', '2026-10-21', 'Unwell',             'approved', 0
  UNION ALL SELECT 'pradhanrajat499@gmail.com',    'sick',        '2026-08-12', '2026-08-12', 'Unwell',             'approved', 0
  UNION ALL SELECT 'pradhanrajat499@gmail.com',    'sick',        '2026-12-02', '2026-12-03', 'Fever',              'approved', 0
  UNION ALL SELECT 'jasmine@gitgi.com',            'sick',        '2026-09-09', '2026-09-09', 'Unwell',             'approved', 0
  UNION ALL SELECT 'jasmine@gitgi.com',            'sick',        '2026-11-24', '2026-11-25', 'Flu',                'approved', 0
  UNION ALL SELECT 'jasmine@gitgi.com',            'bereavement', '2026-11-12', '2026-11-13', 'Family bereavement', 'approved', 0
  UNION ALL SELECT 'nirdeshika@gitgi.com',         'sick',        '2026-08-03', '2026-08-04', 'Flu',                'approved', 0
  UNION ALL SELECT 'nirdeshika@gitgi.com',         'sick',        '2026-09-15', '2026-09-16', 'Fever',              'approved', 0
  UNION ALL SELECT 'nirdeshika@gitgi.com',         'sick',        '2026-10-20', '2026-10-21', 'Unwell',             'approved', 0
  UNION ALL SELECT 'prem@gitgi.com',               'sick',        '2026-07-20', '2026-07-22', 'Viral fever',        'approved', 0
  UNION ALL SELECT 'prem@gitgi.com',               'sick',        '2026-08-24', '2026-08-26', 'Typhoid',            'approved', 0
  UNION ALL SELECT 'prem@gitgi.com',               'sick',        '2026-09-28', '2026-09-30', 'Recovery',           'approved', 0
  UNION ALL SELECT 'apekchhapoudel5@gmail.com',    'sick',        '2026-07-13', '2026-07-17', 'Hospitalised',       'approved', 0
  UNION ALL SELECT 'apekchhapoudel5@gmail.com',    'sick',        '2026-08-10', '2026-08-14', 'Recovery',           'approved', 0
  UNION ALL SELECT 'apekchhapoudel5@gmail.com',    'sick',        '2026-09-07', '2026-09-08', 'Follow-up',          'approved', 0
  UNION ALL SELECT 'apekchhapoudel@gmail.com',     'sick',        '2026-10-07', '2026-10-07', 'Unwell',             'approved', 0
  UNION ALL SELECT 'apekchhapoudel@gmail.com',     'sick',        '2026-12-08', '2026-12-08', 'Dentist',            'pending', 0
  UNION ALL SELECT 't6270669@gmail.com',           'sick',        '2026-11-09', '2026-11-13', 'Surgery',            'approved', 0
  UNION ALL SELECT 'admin.hr@bsrealtyllc.com',     'sick',        '2026-04-06', '2026-04-10', 'Chickenpox',         'approved', 0
  UNION ALL SELECT 'admin.hr@bsrealtyllc.com',     'sick',        '2026-09-02', '2026-09-03', 'Flu',                'approved', 0
  UNION ALL SELECT 'premkathayat13@gmail.com',     'sick',        '2026-02-09', '2026-02-13', 'Dengue',             'approved', 0
  UNION ALL SELECT 'premkathayat13@gmail.com',     'sick',        '2026-05-18', '2026-05-22', 'Recovery',           'approved', 0
  UNION ALL SELECT 'premkathayat13@gmail.com',     'sick',        '2026-10-08', '2026-10-08', 'Unwell',             'approved', 0
  -- Beyond the 12-day balance: the extra days are unpaid (deducted in reports_salary_mock.sql)
  UNION ALL SELECT 'premkathayat13@gmail.com',     'sick',        '2026-11-30', '2026-12-01', 'Fever',              'approved', 1
  UNION ALL SELECT 'apekchhapoudel5@gmail.com',    'sick',        '2026-12-03', '2026-12-04', 'Relapse',            'approved', 2
) l
JOIN employees e ON e.email = l.email
LEFT JOIN employees m ON m.id = e.manager_id;

-- ── 2. Paid Leave balances ──
DELETE FROM leave_balances WHERE year = 2026;

INSERT INTO leave_balances (employee_id, leave_type, total, taken, carried_over, year)
SELECT e.id, 'sick', 12,
       COALESCE((SELECT SUM(DATEDIFF(l.end_date, l.start_date) + 1)
                 FROM leave_requests l
                 WHERE l.employee_id = e.id AND l.leave_type = 'sick' AND l.status = 'approved'
                   AND YEAR(l.start_date) = 2026), 0),
       0, 2026
FROM employees e
WHERE e.status NOT IN ('onboarding', 'terminated');
