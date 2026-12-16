ALTER TABLE `meetings` ADD `livekit_room_name` varchar(255);--> statement-breakpoint
ALTER TABLE `meetings` ADD `livekit_room_status` enum('pending','active','closed') DEFAULT 'pending' NOT NULL;--> statement-breakpoint
ALTER TABLE `meetings` ADD `recurrence_type` enum('daily','weekly','monthly');--> statement-breakpoint
ALTER TABLE `meetings` ADD `recurrence_end_date` datetime;--> statement-breakpoint
ALTER TABLE `meetings` ADD `parent_meeting_id` int;--> statement-breakpoint
ALTER TABLE `calendar_events` ADD `livekit_room_name` varchar(255);--> statement-breakpoint
-- Mark already-cancelled meetings as closed so the LiveKit scheduler ignores them.
UPDATE `meetings` SET `livekit_room_status` = 'closed' WHERE `status` = 'cancelled';
