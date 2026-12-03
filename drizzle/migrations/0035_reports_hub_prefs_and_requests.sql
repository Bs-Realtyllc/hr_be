CREATE TABLE `report_requests` (
	`id` int AUTO_INCREMENT NOT NULL,
	`requested_by` int,
	`title` varchar(150) NOT NULL,
	`description` text NOT NULL,
	`status` enum('open','planned','done','declined') NOT NULL DEFAULT 'open',
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	`updated_by` int,
	CONSTRAINT `report_requests_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `user_preferences` (
	`id` int AUTO_INCREMENT NOT NULL,
	`employee_id` int NOT NULL,
	`pref_key` varchar(64) NOT NULL,
	`value` json NOT NULL,
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `user_preferences_id` PRIMARY KEY(`id`),
	CONSTRAINT `uq_user_preferences_employee_key` UNIQUE(`employee_id`,`pref_key`)
);
--> statement-breakpoint
ALTER TABLE `report_requests` ADD CONSTRAINT `report_requests_requested_by_employees_id_fk` FOREIGN KEY (`requested_by`) REFERENCES `employees`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `report_requests` ADD CONSTRAINT `report_requests_updated_by_employees_id_fk` FOREIGN KEY (`updated_by`) REFERENCES `employees`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `user_preferences` ADD CONSTRAINT `user_preferences_employee_id_employees_id_fk` FOREIGN KEY (`employee_id`) REFERENCES `employees`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `idx_report_requests_status` ON `report_requests` (`status`,`created_at`);