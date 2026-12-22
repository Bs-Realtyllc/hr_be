-- Seed the minimum data every fresh install needs to be operational.
-- Covers what 0002_seed_company_settings, 0039_leave_types, and
-- 0045_sign_in_domains used to do before the baseline squash.
--
-- Uses INSERT IGNORE so re-running against an existing DB is harmless,
-- and admins can change values through the UI without this overwriting them.

-- company_settings: one row is required; app code never does an insert,
-- only updates. Admin fills name/email/website after first login.
INSERT IGNORE INTO `company_settings` (`id`, `name`, `email`, `website`, `late_grace_minutes`, `weekly_off_days`, `overtime_cap_hours`, `attendance_threshold_pct`) VALUES
  (1, NULL, NULL, NULL, 15, '6', 40, 85);
--> statement-breakpoint

-- leave_types: the six built-in types the app ships with.
-- Admins can adjust days/accrual through the UI.
INSERT IGNORE INTO `leave_types` (`key`, `name`, `accrual`, `days`, `carry_over`, `carry_over_limit`, `paid`, `applies_to`, `active`, `sort_order`) VALUES
  ('sick',        'Paid Leave',  'monthly',   1.0,  'all',  NULL, 1, 'all',    1, 1),
  ('bereavement', 'Bereavement', 'per_leave', 3.0,  'none', NULL, 1, 'all',    1, 2),
  ('maternity',   'Maternity',   'per_leave', 60.0, 'none', NULL, 1, 'female', 1, 3),
  ('paternity',   'Paternity',   'per_leave', 30.0, 'none', NULL, 1, 'male',   1, 4),
  ('casual',      'Casual',      'none',      0.0,  'none', NULL, 1, 'all',    0, 5),
  ('annual',      'Annual',      'none',      0.0,  'none', NULL, 1, 'all',    0, 6);
--> statement-breakpoint

-- sign_in_domains: email domains allowed to sign in.
INSERT IGNORE INTO `sign_in_domains` (`domain`) VALUES
  ('bsrealtyllc.com'),
  ('gitgi.com'),
  ('gmail.com'),
  ('student.ioepc.edu.np');
