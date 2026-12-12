-- Custom SQL migration file, put your code below! --
-- Reverses migrations 0017-0020: drops the position-management tables and
-- restores the designations catalog plus the designation/department/manager
-- columns on employees that position management had replaced.

CREATE TABLE IF NOT EXISTS `designations` (
	`id` int AUTO_INCREMENT NOT NULL,
	`title` varchar(100) NOT NULL,
	`department_id` int,
	`is_active` boolean DEFAULT true,
	`created_at` timestamp DEFAULT (now()),
	CONSTRAINT `designations_id` PRIMARY KEY(`id`),
	CONSTRAINT `title` UNIQUE(`title`)
);
--> statement-breakpoint
ALTER TABLE `employees` ADD COLUMN IF NOT EXISTS `designation` varchar(100);
--> statement-breakpoint
ALTER TABLE `employees` ADD COLUMN IF NOT EXISTS `designation_id` int;
--> statement-breakpoint
ALTER TABLE `employees` ADD COLUMN IF NOT EXISTS `department` varchar(100);
--> statement-breakpoint
ALTER TABLE `employees` ADD COLUMN IF NOT EXISTS `department_id` int;
--> statement-breakpoint
ALTER TABLE `employees` ADD COLUMN IF NOT EXISTS `manager_id` int;
--> statement-breakpoint

-- Stub tables so the data-migration INSERT/UPDATE below are safe no-ops on fresh installs
-- (on upgraded DBs these tables already exist with real data).
CREATE TABLE IF NOT EXISTS `positions` (
  `id` int AUTO_INCREMENT NOT NULL,
  `title` varchar(100) NOT NULL,
  `department_id` int,
  `reports_to_position_id` int,
  CONSTRAINT `positions_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `employee_positions` (
  `id` int AUTO_INCREMENT NOT NULL,
  `employee_id` int NOT NULL,
  `position_id` int NOT NULL,
  `is_primary` tinyint(1) DEFAULT 0,
  CONSTRAINT `employee_positions_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint

-- Carry forward existing position-management data before the source tables
-- are dropped (no-op on fresh installs where positions is empty).
INSERT INTO `designations` (`title`, `department_id`, `is_active`, `created_at`)
SELECT `title`, MIN(`department_id`), 1, NOW() FROM `positions` GROUP BY `title`
ON DUPLICATE KEY UPDATE `title` = VALUES(`title`);
--> statement-breakpoint
UPDATE `employees` e
JOIN `employee_positions` ep ON ep.`employee_id` = e.`id` AND ep.`is_primary` = 1
JOIN `positions` p ON p.`id` = ep.`position_id`
JOIN `designations` ds ON ds.`title` = p.`title`
LEFT JOIN `departments` d ON d.`id` = p.`department_id`
SET e.`designation` = p.`title`,
    e.`designation_id` = ds.`id`,
    e.`department` = d.`name`,
    e.`department_id` = p.`department_id`;
--> statement-breakpoint
UPDATE `employees` e
JOIN `employee_positions` ep ON ep.`employee_id` = e.`id` AND ep.`is_primary` = 1
JOIN `positions` p ON p.`id` = ep.`position_id`
JOIN `employee_positions` mgr_ep ON mgr_ep.`position_id` = p.`reports_to_position_id`
SET e.`manager_id` = mgr_ep.`employee_id`
WHERE p.`reports_to_position_id` IS NOT NULL;
--> statement-breakpoint

-- Drop FKs before re-adding so this step is safe on fresh installs
-- (where 0000_baseline.sql already created them) and on upgraded DBs
-- (where they may or may not exist depending on intermediate migrations).
ALTER TABLE `designations` DROP FOREIGN KEY IF EXISTS `designations_department_id_departments_id_fk`;
--> statement-breakpoint
ALTER TABLE `designations` ADD CONSTRAINT `designations_department_id_departments_id_fk` FOREIGN KEY (`department_id`) REFERENCES `departments`(`id`) ON DELETE set null ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `department_id` ON `designations` (`department_id`);
--> statement-breakpoint
ALTER TABLE `employees` DROP FOREIGN KEY IF EXISTS `employees_designation_id_designations_id_fk`;
--> statement-breakpoint
ALTER TABLE `employees` ADD CONSTRAINT `employees_designation_id_designations_id_fk` FOREIGN KEY (`designation_id`) REFERENCES `designations`(`id`) ON DELETE set null ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE `employees` DROP FOREIGN KEY IF EXISTS `employees_department_id_departments_id_fk`;
--> statement-breakpoint
ALTER TABLE `employees` ADD CONSTRAINT `employees_department_id_departments_id_fk` FOREIGN KEY (`department_id`) REFERENCES `departments`(`id`) ON DELETE set null ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE `employees` DROP FOREIGN KEY IF EXISTS `employees_ibfk_1`;
--> statement-breakpoint
ALTER TABLE `employees` ADD CONSTRAINT `employees_ibfk_1` FOREIGN KEY (`manager_id`) REFERENCES `employees`(`id`) ON DELETE set null ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `manager_id` ON `employees` (`manager_id`);
--> statement-breakpoint
DROP TABLE IF EXISTS `employee_positions`;
--> statement-breakpoint
ALTER TABLE `departments` DROP FOREIGN KEY IF EXISTS `departments_head_position_id_positions_id_fk`;
--> statement-breakpoint
ALTER TABLE `departments` DROP COLUMN IF EXISTS `head_position_id`;
--> statement-breakpoint
DROP TABLE IF EXISTS `positions`;
