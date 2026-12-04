-- =============================================================
--  Mock overtime requests for Reports → Overtime & Caps (local dev only)
--
--  Adds overtime_requests for Nov + Dec 2026, tagged with
--  approved_by_name = 'mock:reports-overtime' (a legacy column the app no
--  longer shows). A mix of approved 'worked', reconciled and unreconciled
--  'planned', pending and rejected requests; three people exceed the 40 h
--  monthly cap in December.
--
--  Safe to re-run: the tagged rows are deleted and re-inserted.
--
--  Run:  mysql -u <user> -p <db> < src/db/seed/reports_overtime_mock.sql
--  Undo: DELETE FROM overtime_requests WHERE approved_by_name = 'mock:reports-overtime';
-- =============================================================

DELETE FROM overtime_requests WHERE approved_by_name = 'mock:reports-overtime';

INSERT INTO overtime_requests
  (employee_id, work_date, request_type, hours, actual_hours, reason, status, reviewed_at, reconciled_at, approved_by_name)
SELECT e.id, o.work_date, o.request_type, o.hours, o.actual_hours, o.reason, o.status,
       IF(o.status = 'pending', NULL, CONCAT(o.work_date, ' 18:00:00')),
       IF(o.actual_hours IS NULL, NULL, CONCAT(o.work_date, ' 23:00:00')),
       'mock:reports-overtime'
FROM (
  -- ── December 2026 ──
  -- John Doe: 48 h → over the cap
            SELECT 'John Doe' AS name, '2026-12-02' AS work_date, 'worked' AS request_type, 12.00 AS hours, NULL AS actual_hours, 'Release week — deployment and fixes' AS reason, 'approved' AS status
  UNION ALL SELECT 'John Doe',        '2026-12-06', 'worked',  10.00, NULL, 'Release week — deployment and fixes', 'approved'
  UNION ALL SELECT 'John Doe',        '2026-12-13', 'worked',  14.00, NULL, 'Production incident follow-up',      'approved'
  UNION ALL SELECT 'John Doe',        '2026-12-20', 'planned', 14.00, 12.00, 'Year-end migration',               'approved'
  -- Kshitiz Gajurel: 44.5 h → over the cap
  UNION ALL SELECT 'Kshitiz Gajurel', '2026-12-03', 'worked',  16.50, NULL, 'Production hotfix',                  'approved'
  UNION ALL SELECT 'Kshitiz Gajurel', '2026-12-10', 'worked',  15.00, NULL, 'Sprint deadline',                    'approved'
  UNION ALL SELECT 'Kshitiz Gajurel', '2026-12-17', 'planned', 14.00, 13.00, 'Reports module demo prep',         'approved'
  -- Kiran Magar: 42 h → over the cap
  UNION ALL SELECT 'Kiran Magar',     '2026-12-04', 'worked',  20.00, NULL, 'Regression testing before release', 'approved'
  UNION ALL SELECT 'Kiran Magar',     '2026-12-11', 'worked',  22.00, NULL, 'Regression testing before release', 'approved'
  -- Within the cap
  UNION ALL SELECT 'Priya Thapa',     '2026-12-05', 'worked',  18.00, NULL, 'Sprint deadline',                    'approved'
  UNION ALL SELECT 'Priya Thapa',     '2026-12-12', 'worked',  10.00, NULL, 'Client feedback changes',            'approved'
  UNION ALL SELECT 'Aarav Sharma',    '2026-12-07', 'worked',  16.00, NULL, 'On-call weekend',                    'approved'
  UNION ALL SELECT 'Suman Adhikari',  '2026-12-28', 'planned', 12.00, NULL, 'Month-end payroll close',            'approved'
  UNION ALL SELECT 'Suman Adhikari',  '2026-12-01', 'worked',   6.00, NULL, 'Payroll corrections',                'approved'
  UNION ALL SELECT 'Asha Poudel',     '2026-12-09', 'worked',  11.50, NULL, 'Quarter-end sales push',             'approved'
  UNION ALL SELECT 'Asha Poudel',     '2026-12-15', 'worked',   6.00, NULL, 'Client visit preparation',           'pending'
  UNION ALL SELECT 'Sanjay Lama',     '2026-12-08', 'worked',   9.00, NULL, 'Campaign creatives',                 'approved'
  UNION ALL SELECT 'Pooja Basnet',    '2026-12-14', 'worked',   8.00, NULL, 'Content calendar',                   'pending'
  UNION ALL SELECT 'Bikash Thapa',    '2026-12-16', 'worked',  10.00, NULL, 'Weekend sales event',                'rejected'
  -- ── November 2026 ──
  UNION ALL SELECT 'John Doe',        '2026-11-05', 'worked',  18.00, NULL, 'Client demo',                        'approved'
  UNION ALL SELECT 'John Doe',        '2026-11-19', 'worked',  12.00, NULL, 'Bug bash',                           'approved'
  UNION ALL SELECT 'Aarav Sharma',    '2026-11-08', 'worked',  24.00, NULL, 'On-call weekend',                    'approved'
  UNION ALL SELECT 'Aarav Sharma',    '2026-11-22', 'worked',  20.00, NULL, 'On-call weekend',                    'approved'
  UNION ALL SELECT 'Nisha Shrestha',  '2026-11-12', 'worked',  14.00, NULL, 'Release testing',                    'approved'
  UNION ALL SELECT 'Maya Rai',        '2026-11-27', 'worked',   7.50, NULL, 'Audit preparation',                  'approved'
) o
JOIN employees e ON e.name = o.name AND e.status NOT IN ('onboarding', 'terminated');
