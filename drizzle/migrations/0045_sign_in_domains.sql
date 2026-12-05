CREATE TABLE `sign_in_domains` (
	`domain` varchar(253) NOT NULL,
	`created_by` int,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `sign_in_domains_domain` PRIMARY KEY(`domain`)
);
--> statement-breakpoint
ALTER TABLE `sign_in_domains` ADD CONSTRAINT `sign_in_domains_created_by_employees_id_fk` FOREIGN KEY (`created_by`) REFERENCES `employees`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
-- The domains that were hardcoded in auth.dto.ts until now.
INSERT INTO `sign_in_domains` (`domain`) VALUES ('bsrealtyllc.com'), ('gitgi.com'), ('gmail.com'), ('student.ioepc.edu.np');
