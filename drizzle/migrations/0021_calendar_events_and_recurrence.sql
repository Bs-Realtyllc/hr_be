-- calendar_events: HR-managed company events (in-person or online via LiveKit)
CREATE TABLE IF NOT EXISTS calendar_events (
  id INT AUTO_INCREMENT NOT NULL,
  title VARCHAR(255) NOT NULL,
  description TEXT,
  start_datetime DATETIME NOT NULL,
  end_datetime DATETIME NOT NULL,
  event_type ENUM('in-person', 'online') NOT NULL DEFAULT 'in-person',
  location VARCHAR(500),
  meet_link VARCHAR(500),
  livekit_room_name VARCHAR(255),
  attendees JSON,
  time_zone VARCHAR(100),
  created_by INT,
  updated_by INT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_calendar_events_start (start_datetime),
  CONSTRAINT fk_ce_created_by FOREIGN KEY (created_by) REFERENCES employees(id) ON DELETE SET NULL,
  CONSTRAINT fk_ce_updated_by FOREIGN KEY (updated_by) REFERENCES employees(id) ON DELETE SET NULL
);

-- Add recurrence columns to meetings
ALTER TABLE meetings
  ADD COLUMN IF NOT EXISTS recurrence_type ENUM('daily', 'weekly', 'monthly') NULL,
  ADD COLUMN IF NOT EXISTS recurrence_end_date DATETIME NULL,
  ADD COLUMN IF NOT EXISTS parent_meeting_id INT NULL;
