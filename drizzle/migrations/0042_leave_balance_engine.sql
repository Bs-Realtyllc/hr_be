ALTER TABLE `leave_types` MODIFY COLUMN `accrual` enum('monthly','yearly','per_leave','none') NOT NULL;--> statement-breakpoint
ALTER TABLE `leave_balances` ADD `carried_over` decimal(6,1) DEFAULT 0 NOT NULL;--> statement-breakpoint
-- Company leave policy: sick leave is earned 1 day a month and unused days carry forward without limit.
UPDATE `leave_types` SET `accrual` = 'monthly', `days` = 1, `carry_over` = 'all', `carry_over_limit` = NULL WHERE `key` = 'sick';--> statement-breakpoint
-- Bereavement (3 days), maternity (2 months) and paternity (1 month) are given each time, not as a yearly balance.
UPDATE `leave_types` SET `accrual` = 'per_leave', `days` = 3, `carry_over` = 'none', `carry_over_limit` = NULL WHERE `key` = 'bereavement';--> statement-breakpoint
UPDATE `leave_types` SET `accrual` = 'per_leave', `days` = 60, `carry_over` = 'none', `carry_over_limit` = NULL WHERE `key` = 'maternity';--> statement-breakpoint
UPDATE `leave_types` SET `accrual` = 'per_leave', `days` = 30, `carry_over` = 'none', `carry_over_limit` = NULL WHERE `key` = 'paternity';--> statement-breakpoint
-- Casual and annual leave aren't in the policy: switched off (past requests keep their type).
UPDATE `leave_types` SET `active` = false WHERE `key` IN ('casual', 'annual');--> statement-breakpoint
-- Existing sick balances: 1 day for each month employed in that year.
UPDATE `leave_balances` lb JOIN `employees` e ON e.id = lb.employee_id
SET lb.total = CASE
  WHEN e.start_date IS NULL OR YEAR(e.start_date) < lb.year THEN 12
  WHEN YEAR(e.start_date) = lb.year THEN 13 - MONTH(e.start_date)
  ELSE 0 END
WHERE lb.leave_type = 'sick';
