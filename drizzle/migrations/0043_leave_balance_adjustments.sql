CREATE TABLE `leave_balance_adjustments` (
	`id` int AUTO_INCREMENT NOT NULL,
	`employee_id` int NOT NULL,
	`leave_type` varchar(40) NOT NULL,
	`year` year NOT NULL,
	`days` decimal(6,1) NOT NULL,
	`reason` varchar(255) NOT NULL,
	`created_by` int,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `leave_balance_adjustments_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `leave_balances` ADD `adjusted` decimal(6,1) DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `leave_balance_adjustments` ADD CONSTRAINT `leave_balance_adjustments_employee_id_employees_id_fk` FOREIGN KEY (`employee_id`) REFERENCES `employees`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `leave_balance_adjustments` ADD CONSTRAINT `leave_balance_adjustments_created_by_employees_id_fk` FOREIGN KEY (`created_by`) REFERENCES `employees`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `idx_leave_adjustments_balance` ON `leave_balance_adjustments` (`employee_id`,`leave_type`,`year`);