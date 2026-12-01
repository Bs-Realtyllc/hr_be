-- Adds LiveKit room tracking to calendar_events (online company events),
-- LiveKit room columns to meetings (not in dev's 0019-0033),
-- and recurrence columns to meetings (not in any prior migration).
-- Plain ADD COLUMN: MySQL 8 has no ADD COLUMN IF NOT EXISTS (MariaDB-only).

ALTER TABLE `calendar_events`
  ADD COLUMN `livekit_room_name` varchar(255) NULL;
--> statement-breakpoint
ALTER TABLE `meetings`
  ADD COLUMN `livekit_room_name` varchar(255) NULL,
  ADD COLUMN `livekit_room_status` enum('pending','active','closed') NOT NULL DEFAULT 'pending',
  ADD COLUMN `recurrence_type` enum('daily','weekly','monthly') NULL,
  ADD COLUMN `recurrence_end_date` datetime NULL,
  ADD COLUMN `parent_meeting_id` int NULL;
--> statement-breakpoint
-- Mark already-cancelled meetings as closed so the scheduler ignores them.
UPDATE `meetings` SET `livekit_room_status` = 'closed' WHERE `status` = 'cancelled';
