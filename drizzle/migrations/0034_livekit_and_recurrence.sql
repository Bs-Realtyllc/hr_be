-- Adds LiveKit room tracking to calendar_events (online company events),
-- LiveKit room columns to meetings (not in dev's 0019-0033),
-- and recurrence columns to meetings (not in any prior migration).
-- All additions use IF NOT EXISTS so this is safe to re-run.

ALTER TABLE `calendar_events`
  ADD COLUMN IF NOT EXISTS `livekit_room_name` varchar(255) NULL;

ALTER TABLE `meetings`
  ADD COLUMN IF NOT EXISTS `livekit_room_name` varchar(255) NULL,
  ADD COLUMN IF NOT EXISTS `livekit_room_status` enum('pending','active','closed') NOT NULL DEFAULT 'pending',
  ADD COLUMN IF NOT EXISTS `recurrence_type` enum('daily','weekly','monthly') NULL,
  ADD COLUMN IF NOT EXISTS `recurrence_end_date` datetime NULL,
  ADD COLUMN IF NOT EXISTS `parent_meeting_id` int NULL;

-- Mark already-cancelled meetings as closed so the scheduler ignores them.
UPDATE `meetings` SET `livekit_room_status` = 'closed' WHERE `status` = 'cancelled';
