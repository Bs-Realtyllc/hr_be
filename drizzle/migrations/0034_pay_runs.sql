CREATE TABLE `bs_calendar` (
	`bs_year` smallint NOT NULL,
	`bs_month` tinyint NOT NULL,
	`month_name` varchar(20) NOT NULL,
	`start_date` date NOT NULL,
	`end_date` date NOT NULL,
	`days_in_month` tinyint NOT NULL,
	`fiscal_year` varchar(7) NOT NULL,
	CONSTRAINT `bs_calendar_pk` PRIMARY KEY(`bs_year`,`bs_month`)
);
--> statement-breakpoint
CREATE TABLE `pay_run_items` (
	`id` int AUTO_INCREMENT NOT NULL,
	`pay_run_id` int NOT NULL,
	`emp_id` int NOT NULL,
	`compensation_id` int,
	`days_in_month` tinyint NOT NULL,
	`paid_days` decimal(5,1) NOT NULL,
	`unpaid_leave_days` decimal(5,1) NOT NULL DEFAULT '0',
	`base_salary` decimal(12,2) NOT NULL,
	`overtime_pay` decimal(12,2) NOT NULL,
	`allowances` decimal(12,2) NOT NULL,
	`bonus` decimal(12,2) NOT NULL,
	`leave_deduction` decimal(12,2) NOT NULL,
	`gross_salary` decimal(12,2) NOT NULL,
	`pf_employee` decimal(12,2) NOT NULL,
	`pf_employer` decimal(12,2) NOT NULL,
	`ssf_employee` decimal(12,2) NOT NULL,
	`ssf_employer` decimal(12,2) NOT NULL,
	`tds_amount` decimal(12,2) NOT NULL,
	`other_deductions` decimal(12,2) NOT NULL,
	`net_salary` decimal(12,2) NOT NULL,
	`warnings` json,
	`created_at` timestamp DEFAULT (now()),
	CONSTRAINT `pay_run_items_id` PRIMARY KEY(`id`),
	CONSTRAINT `uq_pay_run_items_run_emp` UNIQUE(`pay_run_id`,`emp_id`)
);
--> statement-breakpoint
CREATE TABLE `pay_runs` (
	`id` int AUTO_INCREMENT NOT NULL,
	`code` varchar(20) NOT NULL,
	`bs_year` smallint NOT NULL,
	`bs_month` tinyint NOT NULL,
	`fiscal_year` varchar(7) NOT NULL,
	`status` enum('open','processing','paid','locked') NOT NULL DEFAULT 'open',
	`total_gross` decimal(14,2),
	`total_net` decimal(14,2),
	`employee_count` int,
	`paid_on` date,
	`locked_at` timestamp,
	`created_by` int,
	`created_at` timestamp DEFAULT (now()),
	CONSTRAINT `pay_runs_id` PRIMARY KEY(`id`),
	CONSTRAINT `uq_pay_runs_code` UNIQUE(`code`),
	CONSTRAINT `uq_pay_runs_bs_period` UNIQUE(`bs_year`,`bs_month`)
);
--> statement-breakpoint
CREATE TABLE `payroll_settings` (
	`id` int AUTO_INCREMENT NOT NULL,
	`pf_employee_rate` decimal(5,2) NOT NULL,
	`pf_employer_rate` decimal(5,2) NOT NULL,
	`ssf_employee_rate` decimal(5,2) NOT NULL,
	`ssf_employer_rate` decimal(5,2) NOT NULL,
	`tax_slabs` json NOT NULL,
	`updated_at` timestamp DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	`updated_by` int,
	CONSTRAINT `payroll_settings_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `leave_balances` MODIFY COLUMN `leave_type` enum('sick','bereavement','maternity','paternity','casual','annual') NOT NULL;--> statement-breakpoint
ALTER TABLE `payroll_adjustments` MODIFY COLUMN `type` enum('overtime_pay','leave_deduction','leave_bonus','bonus','allowance','deduction','fine') NOT NULL;--> statement-breakpoint
ALTER TABLE `employees` ADD `retirement_scheme` enum('none','pf','ssf') DEFAULT 'none' NOT NULL;--> statement-breakpoint
ALTER TABLE `employees` ADD `marital_status` enum('single','married') DEFAULT 'single' NOT NULL;--> statement-breakpoint
ALTER TABLE `leave_requests` ADD `pay_type` enum('paid','unpaid') DEFAULT 'paid' NOT NULL;--> statement-breakpoint
ALTER TABLE `payroll_adjustments` ADD `bs_year` smallint;--> statement-breakpoint
ALTER TABLE `payroll_adjustments` ADD `bs_month` tinyint;--> statement-breakpoint
ALTER TABLE `pay_run_items` ADD CONSTRAINT `pay_run_items_emp_id_employees_id_fk` FOREIGN KEY (`emp_id`) REFERENCES `employees`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `pay_run_items` ADD CONSTRAINT `pay_run_items_pay_run_fk` FOREIGN KEY (`pay_run_id`) REFERENCES `pay_runs`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `pay_run_items` ADD CONSTRAINT `pay_run_items_compensation_fk` FOREIGN KEY (`compensation_id`) REFERENCES `employee_compensation_history`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `pay_runs` ADD CONSTRAINT `pay_runs_created_by_employees_id_fk` FOREIGN KEY (`created_by`) REFERENCES `employees`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `pay_runs` ADD CONSTRAINT `pay_runs_bs_calendar_fk` FOREIGN KEY (`bs_year`,`bs_month`) REFERENCES `bs_calendar`(`bs_year`,`bs_month`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `payroll_settings` ADD CONSTRAINT `payroll_settings_updated_by_employees_id_fk` FOREIGN KEY (`updated_by`) REFERENCES `employees`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `idx_bs_calendar_dates` ON `bs_calendar` (`start_date`,`end_date`);--> statement-breakpoint
CREATE INDEX `idx_bs_calendar_fiscal_year` ON `bs_calendar` (`fiscal_year`);--> statement-breakpoint
CREATE INDEX `idx_pay_run_items_emp` ON `pay_run_items` (`emp_id`);--> statement-breakpoint
CREATE INDEX `idx_pay_runs_fiscal_year` ON `pay_runs` (`fiscal_year`);--> statement-breakpoint
CREATE INDEX `idx_payroll_adjustments_bs_period` ON `payroll_adjustments` (`bs_year`,`bs_month`);