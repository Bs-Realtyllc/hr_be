ALTER TABLE `employees` MODIFY COLUMN `employee_id` varchar(20);--> statement-breakpoint
ALTER TABLE `employees` ADD `employee_type` enum('full-time','part-time') DEFAULT 'full-time' NOT NULL;--> statement-breakpoint
-- Give everyone without a company ID one built from their id (same format as src/pkg/employeeCode.ts).
-- GREATEST: LPAD would cut ids longer than 3 digits.
UPDATE `employees` SET `employee_id` = CONCAT('GITGI-', LPAD(`id`, GREATEST(3, CHAR_LENGTH(`id`)), '0')) WHERE `employee_id` IS NULL OR TRIM(`employee_id`) = '';
