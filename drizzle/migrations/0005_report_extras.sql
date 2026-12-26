-- Starred reports, "Ask for a report" and internship length/status.
-- Databases older than the reverted reports work already have some of these, so each is added only if missing.
CREATE TABLE IF NOT EXISTS `report_requests` (
	`id` int AUTO_INCREMENT NOT NULL,
	`requested_by` int,
	`title` varchar(150) NOT NULL,
	`description` text NOT NULL,
	`status` enum('open','planned','done','declined') NOT NULL DEFAULT 'open',
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	`updated_by` int,
	CONSTRAINT `report_requests_id` PRIMARY KEY(`id`),
	CONSTRAINT `report_requests_requested_by_employees_id_fk` FOREIGN KEY (`requested_by`) REFERENCES `employees`(`id`) ON DELETE set null ON UPDATE no action,
	CONSTRAINT `report_requests_updated_by_employees_id_fk` FOREIGN KEY (`updated_by`) REFERENCES `employees`(`id`) ON DELETE set null ON UPDATE no action,
	INDEX `idx_report_requests_status` (`status`,`created_at`)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `user_preferences` (
	`id` int AUTO_INCREMENT NOT NULL,
	`employee_id` int NOT NULL,
	`pref_key` varchar(64) NOT NULL,
	`value` json NOT NULL,
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `user_preferences_id` PRIMARY KEY(`id`),
	CONSTRAINT `uq_user_preferences_employee_key` UNIQUE(`employee_id`,`pref_key`),
	CONSTRAINT `user_preferences_employee_id_employees_id_fk` FOREIGN KEY (`employee_id`) REFERENCES `employees`(`id`) ON DELETE cascade ON UPDATE no action
);
--> statement-breakpoint
SET @ddl = IF((SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'employees' AND column_name = 'internship_days') = 0, 'ALTER TABLE `employees` ADD `internship_days` int', 'DO 0');
--> statement-breakpoint
PREPARE stmt FROM @ddl;
--> statement-breakpoint
EXECUTE stmt;
--> statement-breakpoint
DEALLOCATE PREPARE stmt;
--> statement-breakpoint
SET @ddl = IF((SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'employees' AND column_name = 'internship_status') = 0, 'ALTER TABLE `employees` ADD `internship_status` enum(''active'',''completed'',''converted'',''terminated'')', 'DO 0');
--> statement-breakpoint
PREPARE stmt FROM @ddl;
--> statement-breakpoint
EXECUTE stmt;
--> statement-breakpoint
DEALLOCATE PREPARE stmt;