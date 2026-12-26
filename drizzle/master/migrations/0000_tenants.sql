CREATE TABLE `tenants` (
	`id` int AUTO_INCREMENT NOT NULL,
	`slug` varchar(30) NOT NULL,
	`name` varchar(150) NOT NULL,
	`db_host` varchar(255) NOT NULL,
	`db_port` int NOT NULL DEFAULT 3306,
	`db_name` varchar(64) NOT NULL,
	`db_user` varchar(32) NOT NULL,
	`db_password` text NOT NULL,
	`plan` enum('trial','pro','enterprise') NOT NULL DEFAULT 'trial',
	`is_active` boolean NOT NULL DEFAULT true,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `tenants_id` PRIMARY KEY(`id`),
	CONSTRAINT `uq_tenants_slug` UNIQUE(`slug`),
	CONSTRAINT `uq_tenants_database` UNIQUE(`db_host`,`db_port`,`db_name`)
);
