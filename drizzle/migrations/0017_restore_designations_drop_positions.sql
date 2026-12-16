-- Custom SQL migration file, put your code below! --
-- Reverses migrations 0017-0020: drops the position-management tables and
-- restores the designations catalog plus the designation/department/manager
-- columns on employees that position management had replaced.
--
-- Idempotent: every step checks information_schema first, so it is safe on a
-- database where some or all of this was already applied but never recorded in
-- __drizzle_migrations. MySQL has no IF NOT EXISTS for columns, constraints or
-- indexes, so those steps build the statement (or a no-op `DO 0`) and run it as
-- a prepared statement.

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
SET @stmt_0017 := IF((SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'employees' AND COLUMN_NAME = 'designation') = 0, 'ALTER TABLE `employees` ADD `designation` varchar(100)', 'DO 0');
--> statement-breakpoint
PREPARE stmt_0017 FROM @stmt_0017;
--> statement-breakpoint
EXECUTE stmt_0017;
--> statement-breakpoint
DEALLOCATE PREPARE stmt_0017;
--> statement-breakpoint
SET @stmt_0017 := IF((SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'employees' AND COLUMN_NAME = 'designation_id') = 0, 'ALTER TABLE `employees` ADD `designation_id` int', 'DO 0');
--> statement-breakpoint
PREPARE stmt_0017 FROM @stmt_0017;
--> statement-breakpoint
EXECUTE stmt_0017;
--> statement-breakpoint
DEALLOCATE PREPARE stmt_0017;
--> statement-breakpoint
SET @stmt_0017 := IF((SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'employees' AND COLUMN_NAME = 'department') = 0, 'ALTER TABLE `employees` ADD `department` varchar(100)', 'DO 0');
--> statement-breakpoint
PREPARE stmt_0017 FROM @stmt_0017;
--> statement-breakpoint
EXECUTE stmt_0017;
--> statement-breakpoint
DEALLOCATE PREPARE stmt_0017;
--> statement-breakpoint
SET @stmt_0017 := IF((SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'employees' AND COLUMN_NAME = 'department_id') = 0, 'ALTER TABLE `employees` ADD `department_id` int', 'DO 0');
--> statement-breakpoint
PREPARE stmt_0017 FROM @stmt_0017;
--> statement-breakpoint
EXECUTE stmt_0017;
--> statement-breakpoint
DEALLOCATE PREPARE stmt_0017;
--> statement-breakpoint
SET @stmt_0017 := IF((SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'employees' AND COLUMN_NAME = 'manager_id') = 0, 'ALTER TABLE `employees` ADD `manager_id` int', 'DO 0');
--> statement-breakpoint
PREPARE stmt_0017 FROM @stmt_0017;
--> statement-breakpoint
EXECUTE stmt_0017;
--> statement-breakpoint
DEALLOCATE PREPARE stmt_0017;
--> statement-breakpoint
-- Carry forward existing position-management data before the source tables
-- are dropped: one designations row per distinct position title, each
-- employee's designation/department pulled from their primary position,
-- and manager_id resolved by walking the position's reports-to chain to
-- whoever currently holds that seat. Skipped when those tables are gone.
SET @stmt_0017 := IF((SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'positions') > 0, 'INSERT IGNORE INTO `designations` (`title`, `department_id`, `is_active`, `created_at`) SELECT `title`, MIN(`department_id`), 1, NOW() FROM `positions` GROUP BY `title`', 'DO 0');
--> statement-breakpoint
PREPARE stmt_0017 FROM @stmt_0017;
--> statement-breakpoint
EXECUTE stmt_0017;
--> statement-breakpoint
DEALLOCATE PREPARE stmt_0017;
--> statement-breakpoint
SET @stmt_0017 := IF((SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'positions') > 0 AND (SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'employee_positions') > 0, 'UPDATE `employees` e JOIN `employee_positions` ep ON ep.`employee_id` = e.`id` AND ep.`is_primary` = 1 JOIN `positions` p ON p.`id` = ep.`position_id` JOIN `designations` ds ON ds.`title` = p.`title` LEFT JOIN `departments` d ON d.`id` = p.`department_id` SET e.`designation` = p.`title`, e.`designation_id` = ds.`id`, e.`department` = d.`name`, e.`department_id` = p.`department_id`', 'DO 0');
--> statement-breakpoint
PREPARE stmt_0017 FROM @stmt_0017;
--> statement-breakpoint
EXECUTE stmt_0017;
--> statement-breakpoint
DEALLOCATE PREPARE stmt_0017;
--> statement-breakpoint
SET @stmt_0017 := IF((SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'positions') > 0 AND (SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'employee_positions') > 0, 'UPDATE `employees` e JOIN `employee_positions` ep ON ep.`employee_id` = e.`id` AND ep.`is_primary` = 1 JOIN `positions` p ON p.`id` = ep.`position_id` JOIN `employee_positions` mgr_ep ON mgr_ep.`position_id` = p.`reports_to_position_id` SET e.`manager_id` = mgr_ep.`employee_id` WHERE p.`reports_to_position_id` IS NOT NULL', 'DO 0');
--> statement-breakpoint
PREPARE stmt_0017 FROM @stmt_0017;
--> statement-breakpoint
EXECUTE stmt_0017;
--> statement-breakpoint
DEALLOCATE PREPARE stmt_0017;
--> statement-breakpoint
SET @stmt_0017 := IF((SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA = DATABASE() AND TABLE_NAME = 'designations' AND CONSTRAINT_NAME = 'designations_department_id_departments_id_fk' AND CONSTRAINT_TYPE = 'FOREIGN KEY') = 0, 'ALTER TABLE `designations` ADD CONSTRAINT `designations_department_id_departments_id_fk` FOREIGN KEY (`department_id`) REFERENCES `departments`(`id`) ON DELETE set null ON UPDATE no action', 'DO 0');
--> statement-breakpoint
PREPARE stmt_0017 FROM @stmt_0017;
--> statement-breakpoint
EXECUTE stmt_0017;
--> statement-breakpoint
DEALLOCATE PREPARE stmt_0017;
--> statement-breakpoint
SET @stmt_0017 := IF((SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'designations' AND INDEX_NAME = 'department_id') = 0, 'CREATE INDEX `department_id` ON `designations` (`department_id`)', 'DO 0');
--> statement-breakpoint
PREPARE stmt_0017 FROM @stmt_0017;
--> statement-breakpoint
EXECUTE stmt_0017;
--> statement-breakpoint
DEALLOCATE PREPARE stmt_0017;
--> statement-breakpoint
SET @stmt_0017 := IF((SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA = DATABASE() AND TABLE_NAME = 'employees' AND CONSTRAINT_NAME = 'employees_designation_id_designations_id_fk' AND CONSTRAINT_TYPE = 'FOREIGN KEY') = 0, 'ALTER TABLE `employees` ADD CONSTRAINT `employees_designation_id_designations_id_fk` FOREIGN KEY (`designation_id`) REFERENCES `designations`(`id`) ON DELETE set null ON UPDATE no action', 'DO 0');
--> statement-breakpoint
PREPARE stmt_0017 FROM @stmt_0017;
--> statement-breakpoint
EXECUTE stmt_0017;
--> statement-breakpoint
DEALLOCATE PREPARE stmt_0017;
--> statement-breakpoint
SET @stmt_0017 := IF((SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA = DATABASE() AND TABLE_NAME = 'employees' AND CONSTRAINT_NAME = 'employees_department_id_departments_id_fk' AND CONSTRAINT_TYPE = 'FOREIGN KEY') = 0, 'ALTER TABLE `employees` ADD CONSTRAINT `employees_department_id_departments_id_fk` FOREIGN KEY (`department_id`) REFERENCES `departments`(`id`) ON DELETE set null ON UPDATE no action', 'DO 0');
--> statement-breakpoint
PREPARE stmt_0017 FROM @stmt_0017;
--> statement-breakpoint
EXECUTE stmt_0017;
--> statement-breakpoint
DEALLOCATE PREPARE stmt_0017;
--> statement-breakpoint
SET @stmt_0017 := IF((SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA = DATABASE() AND TABLE_NAME = 'employees' AND CONSTRAINT_NAME = 'employees_ibfk_1' AND CONSTRAINT_TYPE = 'FOREIGN KEY') = 0, 'ALTER TABLE `employees` ADD CONSTRAINT `employees_ibfk_1` FOREIGN KEY (`manager_id`) REFERENCES `employees`(`id`) ON DELETE set null ON UPDATE no action', 'DO 0');
--> statement-breakpoint
PREPARE stmt_0017 FROM @stmt_0017;
--> statement-breakpoint
EXECUTE stmt_0017;
--> statement-breakpoint
DEALLOCATE PREPARE stmt_0017;
--> statement-breakpoint
SET @stmt_0017 := IF((SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'employees' AND INDEX_NAME = 'manager_id') = 0, 'CREATE INDEX `manager_id` ON `employees` (`manager_id`)', 'DO 0');
--> statement-breakpoint
PREPARE stmt_0017 FROM @stmt_0017;
--> statement-breakpoint
EXECUTE stmt_0017;
--> statement-breakpoint
DEALLOCATE PREPARE stmt_0017;
--> statement-breakpoint
DROP TABLE IF EXISTS `employee_positions`;
--> statement-breakpoint
SET @stmt_0017 := IF((SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA = DATABASE() AND TABLE_NAME = 'departments' AND CONSTRAINT_NAME = 'departments_head_position_id_positions_id_fk' AND CONSTRAINT_TYPE = 'FOREIGN KEY') > 0, 'ALTER TABLE `departments` DROP FOREIGN KEY `departments_head_position_id_positions_id_fk`', 'DO 0');
--> statement-breakpoint
PREPARE stmt_0017 FROM @stmt_0017;
--> statement-breakpoint
EXECUTE stmt_0017;
--> statement-breakpoint
DEALLOCATE PREPARE stmt_0017;
--> statement-breakpoint
SET @stmt_0017 := IF((SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'departments' AND COLUMN_NAME = 'head_position_id') > 0, 'ALTER TABLE `departments` DROP COLUMN `head_position_id`', 'DO 0');
--> statement-breakpoint
PREPARE stmt_0017 FROM @stmt_0017;
--> statement-breakpoint
EXECUTE stmt_0017;
--> statement-breakpoint
DEALLOCATE PREPARE stmt_0017;
--> statement-breakpoint
DROP TABLE IF EXISTS `positions`;
