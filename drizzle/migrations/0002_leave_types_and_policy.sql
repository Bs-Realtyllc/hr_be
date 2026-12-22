-- Leave types: configurable via Settings → Leave Policy
CREATE TABLE IF NOT EXISTS `leave_types` (
  `key` varchar(50) NOT NULL,
  `name` varchar(80) NOT NULL,
  `accrual` enum('monthly','yearly','per_leave','none') NOT NULL DEFAULT 'monthly',
  `days` decimal(5,1) NOT NULL DEFAULT 0,
  `carry_over` enum('all','limit','none') NOT NULL DEFAULT 'none',
  `carry_over_limit` decimal(5,1),
  `paid` boolean NOT NULL DEFAULT true,
  `applies_to` enum('all','female','male') NOT NULL DEFAULT 'all',
  `active` boolean NOT NULL DEFAULT true,
  `sort_order` int NOT NULL DEFAULT 0,
  `created_at` timestamp NOT NULL DEFAULT (now()),
  `updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT `leave_types_key` PRIMARY KEY (`key`)
);
--> statement-breakpoint

-- Seed from the hardcoded enum values that existed before
INSERT IGNORE INTO `leave_types` (`key`,`name`,`accrual`,`days`,`carry_over`,`paid`,`applies_to`,`active`,`sort_order`) VALUES
  ('sick',        'Sick Leave',        'monthly',   1.0, 'none', true, 'all',    true, 0),
  ('casual',      'Casual Leave',      'yearly',   12.0, 'none', true, 'all',    true, 1),
  ('annual',      'Annual Leave',      'yearly',   15.0, 'all',  true, 'all',    true, 2),
  ('bereavement', 'Bereavement Leave', 'per_leave', 3.0, 'none', true, 'all',    true, 3),
  ('maternity',   'Maternity Leave',   'per_leave', 98.0,'none', true, 'female', true, 4),
  ('paternity',   'Paternity Leave',   'per_leave', 15.0,'none', true, 'male',   true, 5);
--> statement-breakpoint

-- Work week settings: single row, seeded with defaults
CREATE TABLE IF NOT EXISTS `work_policy` (
  `id` int NOT NULL AUTO_INCREMENT,
  `weekly_off_days` json NOT NULL DEFAULT (JSON_ARRAY(0,6)),
  `overtime_cap_hours` int NOT NULL DEFAULT 40,
  `attendance_threshold_pct` int NOT NULL DEFAULT 80,
  `updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
  `updated_by` int,
  CONSTRAINT `work_policy_id` PRIMARY KEY (`id`),
  CONSTRAINT `work_policy_updated_by_fk` FOREIGN KEY (`updated_by`) REFERENCES `employees`(`id`) ON DELETE SET NULL
);
--> statement-breakpoint

INSERT IGNORE INTO `work_policy` (`weekly_off_days`,`overtime_cap_hours`,`attendance_threshold_pct`) VALUES
  (JSON_ARRAY(0,6), 40, 80);
--> statement-breakpoint

-- Allowed email domains for sign-in
CREATE TABLE IF NOT EXISTS `sign_in_domains` (
  `domain` varchar(255) NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT (now()),
  `created_by` int,
  CONSTRAINT `sign_in_domains_domain` PRIMARY KEY (`domain`),
  CONSTRAINT `sign_in_domains_created_by_fk` FOREIGN KEY (`created_by`) REFERENCES `employees`(`id`) ON DELETE SET NULL
);
--> statement-breakpoint

-- Manual balance corrections (admin → employee)
CREATE TABLE IF NOT EXISTS `leave_balance_adjustments` (
  `id` int NOT NULL AUTO_INCREMENT,
  `employee_id` int NOT NULL,
  `leave_type` varchar(50) NOT NULL,
  `days` decimal(5,1) NOT NULL,
  `reason` text NOT NULL,
  `created_by` int,
  `created_at` timestamp NOT NULL DEFAULT (now()),
  CONSTRAINT `leave_balance_adjustments_id` PRIMARY KEY (`id`),
  CONSTRAINT `leave_balance_adjustments_employee_fk` FOREIGN KEY (`employee_id`) REFERENCES `employees`(`id`) ON DELETE CASCADE,
  CONSTRAINT `leave_balance_adjustments_created_by_fk` FOREIGN KEY (`created_by`) REFERENCES `employees`(`id`) ON DELETE SET NULL
);
--> statement-breakpoint

DROP INDEX IF EXISTS `idx_lba_employee_type` ON `leave_balance_adjustments`;
--> statement-breakpoint
CREATE INDEX `idx_lba_employee_type` ON `leave_balance_adjustments` (`employee_id`, `leave_type`);
--> statement-breakpoint

-- Widen leave_balances.leave_type from enum to varchar so dynamic types work
ALTER TABLE `leave_balances`
  MODIFY `leave_type` varchar(50) NOT NULL,
  MODIFY `total` decimal(5,1) DEFAULT 0,
  MODIFY `taken` decimal(5,1) DEFAULT 0;
--> statement-breakpoint

-- Widen leave_requests.leave_type from enum to varchar
ALTER TABLE `leave_requests`
  MODIFY `leave_type` varchar(50) NOT NULL;
