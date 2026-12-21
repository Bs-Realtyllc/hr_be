-- Performance 360 reviews: AI-synthesised, manager-finalised review drafts.
-- IF NOT EXISTS: databases that ran this feature branch before the baseline
-- squash already have the table (it was 0052_performance_360 there).
CREATE TABLE IF NOT EXISTS `performance_360_reviews` (
  `id`             int            NOT NULL AUTO_INCREMENT,
  `employee_id`    int            NOT NULL,
  `initiated_by`   int            NOT NULL,
  `period_start`   date           NOT NULL,
  `period_end`     date           NOT NULL,
  `snapshot`       json           NOT NULL COMMENT 'Immutable raw aggregated data sent to the AI',
  `ai_draft`       json           NULL     COMMENT 'Structured output returned by the AI',
  `bias_flags`     json           NULL     COMMENT 'Detected bias warnings',
  `final_draft`    text           NULL     COMMENT 'Manager-edited final version',
  `status`         enum('pending','generated','editing','finalised') NOT NULL DEFAULT 'pending',
  `model_used`     varchar(100)   NULL,
  `tokens_used`    int            NULL,
  `created_at`     timestamp      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at`     timestamp      NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_p360_employee` (`employee_id`),
  KEY `idx_p360_initiated_by` (`initiated_by`),
  KEY `idx_p360_status` (`status`),
  CONSTRAINT `p360_employee_fk`     FOREIGN KEY (`employee_id`)  REFERENCES `employees` (`id`) ON DELETE CASCADE,
  CONSTRAINT `p360_initiated_by_fk` FOREIGN KEY (`initiated_by`) REFERENCES `employees` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
