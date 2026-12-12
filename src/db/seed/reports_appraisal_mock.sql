-- =============================================================
--  Mock performance reviews for Reports → Appraisal Results (local dev only)
--
--  Reviews for 2025-H2 and 2026-H1 (submitted / acknowledged) plus two
--  2026-H2 drafts, with overall ratings spread over every band:
--  below 2.5 · 2.5–3.5 · above 3.5. Category ratings sit around the overall.
--  Tagged with manager_comments starting '[mock]'.
--
--  Safe to re-run: tagged rows are deleted and re-inserted; an existing real
--  review for the same employee + period is left alone (INSERT IGNORE).
--
--  Keyed by employee email (two people are named Riya Sunar).
--
--  Run:  mysql -u <user> -p <db> < src/db/seed/reports_appraisal_mock.sql
--  Undo: DELETE FROM performance_reviews WHERE manager_comments LIKE '[mock]%';
-- =============================================================

DELETE FROM performance_reviews WHERE manager_comments LIKE '[mock]%';

INSERT IGNORE INTO performance_reviews
  (employee_id, reviewer_id, review_period, overall_rating, category_ratings,
   strengths, improvements, manager_comments, status, submitted_at, acknowledged_at)
SELECT e.id, rv.id, r.period, r.overall,
       JSON_OBJECT(
         'technical',       LEAST(5, GREATEST(1, ROUND(r.overall + 0.4))),
         'communication',   LEAST(5, GREATEST(1, ROUND(r.overall - 0.3))),
         'teamwork',        LEAST(5, GREATEST(1, ROUND(r.overall + 0.1))),
         'ownership',       LEAST(5, GREATEST(1, ROUND(r.overall - 0.1))),
         'problem_solving', LEAST(5, GREATEST(1, ROUND(r.overall + 0.2)))
       ),
       'Delivers reliably on assigned work.',
       'Share progress earlier with the team.',
       CONCAT('[mock] ', r.note),
       r.status,
       IF(r.status = 'draft', NULL, r.submitted),
       IF(r.status = 'acknowledged', DATE_ADD(r.submitted, INTERVAL 3 DAY), NULL)
FROM (
  -- ── 2026-H1 ──
            SELECT 'rama@gitgi.com' AS email, 'ramchandra@gitgi.com' AS reviewer, '2026-H1' AS period, 4.6 AS overall, 'acknowledged' AS status, '2026-07-08 10:00:00' AS submitted, 'Led the release; top performer.' AS note
  UNION ALL SELECT 'prayashjungkhadka@gmail.com', 'ramchandra@gitgi.com',      '2026-H1', 4.2, 'acknowledged', '2026-07-08 11:00:00', 'Strong delivery on the reports module.'
  UNION ALL SELECT 'pradhanrajat499@gmail.com',     'kshitiz@gitgi.com',    '2026-H1', 3.4, 'submitted',    '2026-07-09 10:00:00', 'Solid first half.'
  UNION ALL SELECT 'nirdeshika@gitgi.com',     'archana@gitgi.com',  '2026-H1', 3.8, 'acknowledged', '2026-07-09 14:00:00', 'Thorough testing.'
  UNION ALL SELECT 'bhattarai.bijaya16@gmail.com',      'kshitiz@gitgi.com',    '2026-H1', 2.8, 'submitted',    '2026-07-10 09:00:00', 'Learning quickly; needs more ownership.'
  UNION ALL SELECT 'jasmine@gitgi.com',        'madhu@gitgi.com',   '2026-H1', 3.1, 'acknowledged', '2026-07-10 10:00:00', 'Accurate books.'
  UNION ALL SELECT 'prem@gitgi.com',  'madhu@gitgi.com',   '2026-H1', 2.2, 'submitted',    '2026-07-10 11:00:00', 'Missed two payroll deadlines.'
  UNION ALL SELECT 'apekchhapoudel5@gmail.com',    'dilip@gitgi.com',     '2026-H1', 3.6, 'acknowledged', '2026-07-11 10:00:00', 'Smooth onboarding process.'
  UNION ALL SELECT 'apekchhapoudel@gmail.com',    'riyasunar207@gmail.com',        '2026-H1', 4.0, 'submitted',    '2026-07-11 12:00:00', 'Great content calendar.'
  UNION ALL SELECT 't6270669@gmail.com',     'riyasunar207@gmail.com',        '2026-H1', 2.4, 'submitted',    '2026-07-11 13:00:00', 'Quality slipped on campaigns.'
  UNION ALL SELECT 'admin.hr@bsrealtyllc.com',     'sunarriya45@gmail.com', '2026-H1', 3.3, 'acknowledged', '2026-07-12 10:00:00', 'Hit quarterly target.'
  UNION ALL SELECT 'premkathayat13@gmail.com',    'sunarriya45@gmail.com', '2026-H1', 1.9, 'submitted',    '2026-07-12 11:00:00', 'Below target; improvement plan agreed.'
  UNION ALL SELECT 'kshitiz@gitgi.com',    'ramchandra@gitgi.com',      '2026-H1', 4.1, 'acknowledged', '2026-07-13 10:00:00', 'Grew the team well.'
  UNION ALL SELECT 'archana@gitgi.com',  'ramchandra@gitgi.com',      '2026-H1', 3.5, 'submitted',    '2026-07-13 11:00:00', 'Steady QA leadership.'
  -- ── 2025-H2 ──
  UNION ALL SELECT 'rama@gitgi.com',        'ramchandra@gitgi.com',      '2025-H2', 4.3, 'acknowledged', '2026-01-10 10:00:00', 'Consistently strong.'
  UNION ALL SELECT 'prayashjungkhadka@gmail.com', 'ramchandra@gitgi.com',      '2025-H2', 3.7, 'acknowledged', '2026-01-10 11:00:00', 'Good growth.'
  UNION ALL SELECT 'jasmine@gitgi.com',        'madhu@gitgi.com',   '2025-H2', 2.9, 'acknowledged', '2026-01-11 10:00:00', 'Meets expectations.'
  UNION ALL SELECT 'prem@gitgi.com',  'madhu@gitgi.com',   '2025-H2', 2.6, 'acknowledged', '2026-01-11 11:00:00', 'Needs to tighten deadlines.'
  UNION ALL SELECT 'kshitiz@gitgi.com',    'ramchandra@gitgi.com',      '2025-H2', 3.9, 'acknowledged', '2026-01-12 10:00:00', 'Reliable manager.'
  UNION ALL SELECT 'archana@gitgi.com',  'ramchandra@gitgi.com',      '2025-H2', 3.2, 'submitted',    '2026-01-12 11:00:00', 'Solid.'
  -- ── 2026-H2 drafts (hidden unless "Include drafts" is ticked) ──
  UNION ALL SELECT 'rama@gitgi.com',        'ramchandra@gitgi.com',      '2026-H2', 4.4, 'draft',        NULL,                  'Draft — in progress.'
  UNION ALL SELECT 'pradhanrajat499@gmail.com',     'kshitiz@gitgi.com',    '2026-H2', NULL, 'draft',       NULL,                  'Draft — not rated yet.'
) r
JOIN employees e  ON e.email = r.email
JOIN employees rv ON rv.email = r.reviewer;
