-- Half days, unpaid days, carry-over and the year of a balance adjustment.
-- Databases older than the reverted leave work still have some of these columns, so each is added only if missing.
SET @ddl = IF((SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'leave_requests' AND column_name = 'half_day') = 0, 'ALTER TABLE `leave_requests` ADD `half_day` boolean DEFAULT false NOT NULL', 'DO 0');
--> statement-breakpoint
PREPARE stmt FROM @ddl;
--> statement-breakpoint
EXECUTE stmt;
--> statement-breakpoint
DEALLOCATE PREPARE stmt;
--> statement-breakpoint
SET @ddl = IF((SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'leave_requests' AND column_name = 'unpaid_days') = 0, 'ALTER TABLE `leave_requests` ADD `unpaid_days` decimal(6,1) DEFAULT 0 NOT NULL', 'DO 0');
--> statement-breakpoint
PREPARE stmt FROM @ddl;
--> statement-breakpoint
EXECUTE stmt;
--> statement-breakpoint
DEALLOCATE PREPARE stmt;
--> statement-breakpoint
SET @ddl = IF((SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'leave_balances' AND column_name = 'carried_over') = 0, 'ALTER TABLE `leave_balances` ADD `carried_over` decimal(6,1) DEFAULT 0 NOT NULL', 'DO 0');
--> statement-breakpoint
PREPARE stmt FROM @ddl;
--> statement-breakpoint
EXECUTE stmt;
--> statement-breakpoint
DEALLOCATE PREPARE stmt;
--> statement-breakpoint
SET @ddl = IF((SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'leave_balance_adjustments' AND column_name = 'year') = 0, 'ALTER TABLE `leave_balance_adjustments` ADD `year` year', 'DO 0');
--> statement-breakpoint
PREPARE stmt FROM @ddl;
--> statement-breakpoint
EXECUTE stmt;
--> statement-breakpoint
DEALLOCATE PREPARE stmt;
--> statement-breakpoint
UPDATE `leave_balance_adjustments` SET `year` = YEAR(`created_at`) WHERE `year` IS NULL;
