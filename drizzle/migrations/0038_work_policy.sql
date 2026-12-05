ALTER TABLE `company_settings` ADD `weekly_off_days` varchar(20) DEFAULT '6' NOT NULL;--> statement-breakpoint
ALTER TABLE `company_settings` ADD `overtime_cap_hours` int DEFAULT 40 NOT NULL;