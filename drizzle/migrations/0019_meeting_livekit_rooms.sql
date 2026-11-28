-- Adds LiveKit room tracking columns to the meetings table.
-- livekit_room_name: unique room identifier (e.g. mtg-<uuid>), set at creation time
-- livekit_room_status: lifecycle state driven by the meeting room scheduler

ALTER TABLE `meetings`
  ADD COLUMN `livekit_room_name` varchar(255) NULL,
  ADD COLUMN `livekit_room_status` enum('pending','active','closed') NOT NULL DEFAULT 'pending';

-- Mark already-cancelled meetings as closed so the scheduler ignores them.
UPDATE `meetings` SET `livekit_room_status` = 'closed' WHERE `status` = 'cancelled';
