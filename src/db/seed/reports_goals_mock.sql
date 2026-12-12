-- =============================================================
--  Mock goals for Reports → Goal Status (local dev only)
--
--  Goals for the real roster, grouped by the report into half-years by due
--  date:
--    2025-H2 / 2026-H1  closed periods: mostly completed, some missed
--    2026-H2            current: completed, in progress, at risk, not started
--    2027-H1            upcoming: not started
--    no due date        two open-ended goals
--  Individual, team and company goals, so the category filter has data.
--  Only people who had joined by a goal's start date get it. Progress
--  (current_value) matches the status.
--
--  Tagged with a description starting '[mock]'. Keyed by employee email
--  (two people are named Riya Sunar).
--
--  Safe to re-run: tagged rows are deleted and re-inserted.
--
--  Run:  mysql -u <user> -p <db> < src/db/seed/reports_goals_mock.sql
--  Undo: DELETE FROM goals WHERE description LIKE '[mock]%';
-- =============================================================

DELETE FROM goals WHERE description LIKE '[mock]%';

INSERT INTO goals
  (employee_id, title, description, category, metric_unit, target_value, current_value, weight, status, start_date, due_date, created_by)
SELECT e.id, g.title, CONCAT('[mock] ', g.title), g.category, g.unit, g.target, g.current, g.weight, g.status,
       g.start_date, g.due_date, COALESCE(m.id, e.id)
FROM (
  -- ── 2025-H2 (closed) ──
            SELECT 'bal@gitgi.com' AS email, 'Close FY 2025 revenue target' AS title, 'company' AS category, '%' AS unit, 100 AS target, 100 AS current, 5 AS weight, 'completed' AS status, '2025-07-01' AS start_date, '2025-12-31' AS due_date
  UNION ALL SELECT 'ramchandra@gitgi.com',        'Migrate servers to new cloud provider',  'team',       '%',     100, 100, 4, 'completed',   '2025-07-01', '2025-11-30'
  UNION ALL SELECT 'kshitiz@gitgi.com',           'Ship HR platform v1',                    'team',       '%',     100, 100, 5, 'completed',   '2025-07-01', '2025-12-15'
  UNION ALL SELECT 'rama@gitgi.com',              'Build employee directory UI',            'individual', '%',     100, 100, 3, 'completed',   '2025-08-01', '2025-10-31'
  UNION ALL SELECT 'prayashjungkhadka@gmail.com', 'Payroll API endpoints',                  'individual', '%',     100, 100, 3, 'completed',   '2025-08-01', '2025-11-30'
  UNION ALL SELECT 'archana@gitgi.com',           'Publish mobile app beta',                'individual', '%',     100,  70, 3, 'missed',      '2025-07-15', '2025-12-31'
  UNION ALL SELECT 'riyasunar207@gmail.com',      'Design system v1',                       'individual', '%',     100, 100, 3, 'completed',   '2025-07-01', '2025-09-30'
  UNION ALL SELECT 'madhu@gitgi.com',             'Complete FY 2081/82 audit',              'company',    '%',     100, 100, 4, 'completed',   '2025-07-15', '2025-10-31'
  UNION ALL SELECT 'dilip@gitgi.com',             'Grow inbound leads',                     'team',       'leads', 300, 210, 4, 'missed',      '2025-07-01', '2025-12-31'
  -- ── 2026-H1 (closed) ──
  UNION ALL SELECT 'bal@gitgi.com',               'Sign 3 new enterprise clients',          'company',    'clients', 3,   3, 5, 'completed',   '2026-01-01', '2026-06-30'
  UNION ALL SELECT 'ramchandra@gitgi.com',        'Cut infrastructure cost by 15%',         'team',       '%',      15,  15, 4, 'completed',   '2026-01-01', '2026-06-30'
  UNION ALL SELECT 'madhu@gitgi.com',             'Automate monthly payroll sheet',         'team',       '%',     100, 100, 3, 'completed',   '2026-01-15', '2026-05-31'
  UNION ALL SELECT 'dilip@gitgi.com',             'Launch company website redesign',        'company',    '%',     100, 100, 4, 'completed',   '2026-01-01', '2026-04-30'
  UNION ALL SELECT 'kshitiz@gitgi.com',           'Reduce production bugs by 30%',          'team',       '%',      30,  30, 4, 'completed',   '2026-01-01', '2026-06-30'
  UNION ALL SELECT 'kshitiz@gitgi.com',           'Hire two engineering interns',           'team',       'hires',   2,   2, 2, 'completed',   '2026-03-01', '2026-06-30'
  UNION ALL SELECT 'rama@gitgi.com',              'Leave management screens',               'individual', '%',     100, 100, 3, 'completed',   '2026-01-05', '2026-03-31'
  UNION ALL SELECT 'rama@gitgi.com',              'Frontend test coverage to 60%',          'individual', '%',      60,  45, 2, 'missed',      '2026-01-05', '2026-06-30'
  UNION ALL SELECT 'prayashjungkhadka@gmail.com', 'Attendance clock-in service',            'individual', '%',     100, 100, 3, 'completed',   '2026-01-05', '2026-04-30'
  UNION ALL SELECT 'archana@gitgi.com',           'Mobile app on Play Store',               'individual', '%',     100, 100, 4, 'completed',   '2026-01-05', '2026-05-31'
  UNION ALL SELECT 'archana@gitgi.com',           'App crash-free rate 99%',                'individual', '%',      99,  97, 2, 'missed',      '2026-02-01', '2026-06-30'
  UNION ALL SELECT 'riyasunar207@gmail.com',      'Mobile app UI kit',                      'individual', '%',     100, 100, 3, 'completed',   '2026-01-05', '2026-04-30'
  UNION ALL SELECT 'riyasunar207@gmail.com',      'Usability study with 10 users',          'individual', 'users',  10,   6, 2, 'missed',      '2026-03-01', '2026-06-30'
  -- ── 2026-H2 (current) ──
  UNION ALL SELECT 'bal@gitgi.com',               'Reach 25 employees',                     'company',    'people', 25,  20, 4, 'in_progress', '2026-07-01', '2026-12-31'
  UNION ALL SELECT 'ramchandra@gitgi.com',        'ISO 27001 readiness',                    'company',    '%',     100,  45, 4, 'at_risk',     '2026-07-01', '2026-12-31'
  UNION ALL SELECT 'madhu@gitgi.com',             'Pay-run module live',                    'team',       '%',     100,  60, 4, 'in_progress', '2026-08-01', '2026-12-31'
  UNION ALL SELECT 'dilip@gitgi.com',             'Run 4 marketing campaigns',              'team',       'campaigns', 4, 4, 3, 'completed',   '2026-07-01', '2026-11-30'
  UNION ALL SELECT 'kshitiz@gitgi.com',           'Reports module complete',                'team',       '%',     100,  80, 5, 'in_progress', '2026-09-01', '2026-12-31'
  UNION ALL SELECT 'kshitiz@gitgi.com',           'Mentor interns to independent tasks',    'team',       'interns',  4,   2, 2, 'at_risk',     '2026-07-15', '2026-12-31'
  UNION ALL SELECT 'rama@gitgi.com',              'Reports hub and 12 reports',             'individual', 'reports', 12,  11, 4, 'in_progress', '2026-09-01', '2026-12-31'
  UNION ALL SELECT 'rama@gitgi.com',              'Responsive layout for tablets',          'individual', '%',     100, 100, 2, 'completed',   '2026-07-01', '2026-10-31'
  UNION ALL SELECT 'prayashjungkhadka@gmail.com', 'Analytics API for reports',              'individual', '%',     100,  75, 4, 'in_progress', '2026-09-01', '2026-12-31'
  UNION ALL SELECT 'archana@gitgi.com',           'Offline mode in mobile app',             'individual', '%',     100,  30, 3, 'at_risk',     '2026-08-01', '2026-12-15'
  UNION ALL SELECT 'riyasunar207@gmail.com',      'Design reports module screens',          'individual', '%',     100, 100, 3, 'completed',   '2026-08-01', '2026-11-15'
  UNION ALL SELECT 'sunarriya45@gmail.com',       'Product roadmap for 2027',               'team',       '%',     100,  50, 3, 'in_progress', '2026-09-15', '2026-12-31'
  UNION ALL SELECT 'pradhanrajat499@gmail.com',   'Complete full-stack onboarding project', 'individual', '%',     100, 100, 3, 'completed',   '2026-07-01', '2026-09-30'
  UNION ALL SELECT 'pradhanrajat499@gmail.com',   'Own the inbox feature',                  'individual', '%',     100,  55, 3, 'in_progress', '2026-10-01', '2026-12-31'
  UNION ALL SELECT 'prem@gitgi.com',              'Learn Next.js app router',               'individual', '%',     100, 100, 2, 'completed',   '2026-07-01', '2026-08-31'
  UNION ALL SELECT 'prem@gitgi.com',              'Build settings page tabs',               'individual', '%',     100,  35, 3, 'at_risk',     '2026-10-01', '2026-12-20'
  UNION ALL SELECT 'nirdeshika@gitgi.com',        'Mobile attendance screen',               'individual', '%',     100,  60, 3, 'in_progress', '2026-09-01', '2026-12-31'
  UNION ALL SELECT 'jasmine@gitgi.com',           'Redesign onboarding flow',               'individual', '%',     100,  70, 3, 'in_progress', '2026-09-01', '2026-12-31'
  UNION ALL SELECT 'apekchhapoudel5@gmail.com',   'Icon set for the HR app',                'individual', 'icons',  60,  20, 2, 'at_risk',     '2026-08-01', '2026-11-30'
  UNION ALL SELECT 'apekchhapoudel@gmail.com',    'Figma components course',                'individual', '%',     100,   0, 1, 'not_started', '2026-10-01', '2026-12-31'
  UNION ALL SELECT 'admin.hr@bsrealtyllc.com',    'Collect leave policy acceptance',        'company',    '%',     100,  90, 2, 'in_progress', '2026-11-01', '2026-12-31'
  -- ── 2027-H1 (upcoming) ──
  UNION ALL SELECT 'bal@gitgi.com',               'Open second office',                     'company',    '%',     100,   0, 5, 'not_started', '2027-01-01', '2027-06-30'
  UNION ALL SELECT 'kshitiz@gitgi.com',           'Move CI to self-hosted runners',         'team',       '%',     100,   0, 3, 'not_started', '2027-01-01', '2027-03-31'
  UNION ALL SELECT 'rama@gitgi.com',              'Frontend test coverage to 60%',          'individual', '%',      60,   0, 3, 'not_started', '2027-01-01', '2027-06-30'
  UNION ALL SELECT 'nirdeshika@gitgi.com',        'Publish iOS build',                      'individual', '%',     100,   0, 3, 'not_started', '2027-01-01', '2027-05-31'
  -- ── No due date ──
  UNION ALL SELECT 'riyasunar207@gmail.com',      'Keep design system documented',          'individual', '%',     100,  40, 1, 'in_progress', '2026-01-01', NULL
  UNION ALL SELECT 'dilip@gitgi.com',             'Grow LinkedIn following',                'team',       'followers', 5000, 3100, 2, 'in_progress', '2026-01-01', NULL
) g
JOIN employees e ON e.email = g.email
LEFT JOIN employees m ON m.id = e.manager_id
WHERE e.start_date IS NULL OR g.start_date >= e.start_date;
