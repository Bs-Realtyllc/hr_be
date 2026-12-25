ALTER TABLE `tenants` ADD `url` varchar(255) NOT NULL;--> statement-breakpoint
ALTER TABLE `tenants` ADD CONSTRAINT `uq_tenants_url` UNIQUE(`url`);