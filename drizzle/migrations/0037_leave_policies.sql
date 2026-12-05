CREATE TABLE `leave_policies` (
	`leave_type` enum('sick','bereavement','maternity','paternity') NOT NULL,
	`days_per_year` int NOT NULL,
	`updated_at` timestamp DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	`updated_by` int,
	CONSTRAINT `leave_policies_leave_type` PRIMARY KEY(`leave_type`)
);
--> statement-breakpoint
-- Start from the allotment that used to be hardcoded, so nothing changes until an admin edits it.
INSERT INTO `leave_policies` (`leave_type`, `days_per_year`) VALUES
  ('sick', 12),
  ('bereavement', 3),
  ('maternity', 60),
  ('paternity', 30);
