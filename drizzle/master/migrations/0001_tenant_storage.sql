ALTER TABLE `tenants` ADD `mongo_db` varchar(63) NOT NULL;--> statement-breakpoint
ALTER TABLE `tenants` ADD `storage_folder` varchar(30) NOT NULL;--> statement-breakpoint
ALTER TABLE `tenants` ADD CONSTRAINT `uq_tenants_mongo_db` UNIQUE(`mongo_db`);--> statement-breakpoint
ALTER TABLE `tenants` ADD CONSTRAINT `uq_tenants_storage_folder` UNIQUE(`storage_folder`);