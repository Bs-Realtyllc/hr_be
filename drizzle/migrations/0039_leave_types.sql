CREATE TABLE `leave_types` (
	`key` varchar(40) NOT NULL,
	`name` varchar(80) NOT NULL,
	`accrual` enum('monthly','yearly','none') NOT NULL,
	`days` decimal(5,1) NOT NULL DEFAULT 0,
	`carry_over` enum('all','limit','none') NOT NULL DEFAULT 'none',
	`carry_over_limit` decimal(5,1),
	`paid` boolean NOT NULL DEFAULT true,
	`applies_to` enum('all','female','male') NOT NULL DEFAULT 'all',
	`active` boolean NOT NULL DEFAULT true,
	`sort_order` int NOT NULL DEFAULT 0,
	`updated_at` timestamp DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	`updated_by` int,
	CONSTRAINT `leave_types_key` PRIMARY KEY(`key`)
);
--> statement-breakpoint
ALTER TABLE `leave_balances` MODIFY COLUMN `leave_type` varchar(40) NOT NULL;--> statement-breakpoint
ALTER TABLE `leave_balances` MODIFY COLUMN `total` decimal(6,1) DEFAULT 0;--> statement-breakpoint
ALTER TABLE `leave_balances` MODIFY COLUMN `taken` decimal(6,1) DEFAULT 0;--> statement-breakpoint
ALTER TABLE `leave_requests` MODIFY COLUMN `leave_type` varchar(40) NOT NULL;--> statement-breakpoint
-- The types that used to be hardcoded. Yearly days come from leave_policies (migration 0037)
-- in case an admin already changed them. Casual and annual had no balance before, so they
-- start as "not tracked": no balance and no salary deduction (previously every approved
-- day of them was deducted, because their missing balance counted as 0).
INSERT INTO `leave_types` (`key`, `name`, `accrual`, `days`, `carry_over`, `paid`, `applies_to`, `sort_order`) VALUES
  ('sick', 'Sick', 'yearly', COALESCE((SELECT `days_per_year` FROM `leave_policies` WHERE `leave_type` = 'sick'), 12), 'none', true, 'all', 1),
  ('bereavement', 'Bereavement', 'yearly', COALESCE((SELECT `days_per_year` FROM `leave_policies` WHERE `leave_type` = 'bereavement'), 3), 'none', true, 'all', 2),
  ('maternity', 'Maternity', 'yearly', COALESCE((SELECT `days_per_year` FROM `leave_policies` WHERE `leave_type` = 'maternity'), 60), 'none', true, 'female', 3),
  ('paternity', 'Paternity', 'yearly', COALESCE((SELECT `days_per_year` FROM `leave_policies` WHERE `leave_type` = 'paternity'), 30), 'none', true, 'male', 4),
  ('casual', 'Casual', 'none', 0, 'none', true, 'all', 5),
  ('annual', 'Annual', 'none', 0, 'none', true, 'all', 6);
