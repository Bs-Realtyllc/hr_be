-- Growth (Performance) module migration
-- Extends performance_reviews with self-assessment columns, goal_ratings, and final_rating
-- Adds performance_cycles and cycle_reviews tables
-- All changes use IF NOT EXISTS / MODIFY guards so this is safe to re-run.

-- 1. Extend the status enum on performance_reviews and add new columns
ALTER TABLE `performance_reviews`
  MODIFY COLUMN `status` enum(
    'draft',
    'self_assess_requested',
    'self_assessed',
    'submitted',
    'acknowledged'
  ) NOT NULL DEFAULT 'draft';
--> statement-breakpoint
ALTER TABLE `performance_reviews`
  ADD COLUMN IF NOT EXISTS `self_ratings`    json          NULL,
  ADD COLUMN IF NOT EXISTS `self_strengths`  text          NULL,
  ADD COLUMN IF NOT EXISTS `self_improvements` text        NULL,
  ADD COLUMN IF NOT EXISTS `final_rating`    decimal(2,1)  NULL,
  ADD COLUMN IF NOT EXISTS `goal_ratings`    json          NULL;
--> statement-breakpoint

-- 2. Create performance_cycles table
CREATE TABLE IF NOT EXISTS `performance_cycles` (
  `id`           int            NOT NULL AUTO_INCREMENT,
  `name`         varchar(200)   NOT NULL,
  `period_label` varchar(50)    NOT NULL,
  `due_date`     date           NOT NULL,
  `status`       enum('active','completed','cancelled') NOT NULL DEFAULT 'active',
  `created_by`   int            NULL,
  `created_at`   timestamp      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at`   timestamp      NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_perf_cycles_status` (`status`),
  CONSTRAINT `performance_cycles_created_by_fk`
    FOREIGN KEY (`created_by`) REFERENCES `employees` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
--> statement-breakpoint

-- 3. Create cycle_reviews join table
CREATE TABLE IF NOT EXISTS `cycle_reviews` (
  `cycle_id`  int NOT NULL,
  `review_id` int NOT NULL,
  PRIMARY KEY (`cycle_id`, `review_id`),
  KEY `idx_cycle_reviews_review` (`review_id`),
  CONSTRAINT `cycle_reviews_cycle_fk`
    FOREIGN KEY (`cycle_id`)  REFERENCES `performance_cycles` (`id`) ON DELETE CASCADE,
  CONSTRAINT `cycle_reviews_review_fk`
    FOREIGN KEY (`review_id`) REFERENCES `performance_reviews` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
