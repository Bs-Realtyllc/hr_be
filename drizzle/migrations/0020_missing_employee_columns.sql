-- Adds every column present in drizzle/schema.ts employees table
-- but absent from the hr_mock database.
-- Safe to re-run: each ADD COLUMN is wrapped in a check via IF NOT EXISTS
-- (MariaDB 10.x supports this natively).

ALTER TABLE `employees`
  ADD COLUMN IF NOT EXISTS `profile_picture`           varchar(255)                                      NULL,
  ADD COLUMN IF NOT EXISTS `designation`               varchar(100)                                      NULL,
  ADD COLUMN IF NOT EXISTS `department`                varchar(100)                                      NULL,
  ADD COLUMN IF NOT EXISTS `timezone`                  varchar(50)                                       NOT NULL DEFAULT 'UTC',
  ADD COLUMN IF NOT EXISTS `work_hours`                varchar(50)                                       NOT NULL DEFAULT '9 AM - 5 PM',
  ADD COLUMN IF NOT EXISTS `salary`                    decimal(10,2)                                     NULL,
  ADD COLUMN IF NOT EXISTS `pay_frequency`             enum('monthly','biweekly','weekly')               NOT NULL DEFAULT 'monthly',
  ADD COLUMN IF NOT EXISTS `two_factor_backup_codes`   json                                              NULL,
  ADD COLUMN IF NOT EXISTS `employee_id`               varchar(8)                                        NULL,
  ADD COLUMN IF NOT EXISTS `nationality`               varchar(40)                                       NULL,
  ADD COLUMN IF NOT EXISTS `current_address`           varchar(60)                                       NULL,
  ADD COLUMN IF NOT EXISTS `permanent_address`         varchar(60)                                       NULL,
  ADD COLUMN IF NOT EXISTS `emergency_contact_name`    varchar(150)                                      NULL,
  ADD COLUMN IF NOT EXISTS `emergency_contact_relation` varchar(30)                                      NULL,
  ADD COLUMN IF NOT EXISTS `emergency_contact_phone`   varchar(20)                                       NULL,
  ADD COLUMN IF NOT EXISTS `emergency_contact_email`   varchar(150)                                      NULL,
  ADD COLUMN IF NOT EXISTS `emergency_contact_address` varchar(60)                                       NULL,
  ADD COLUMN IF NOT EXISTS `work_location`             enum('remote','onsite','hybrid')                  NOT NULL DEFAULT 'onsite',
  ADD COLUMN IF NOT EXISTS `account_holder_name`       varchar(100)                                      NULL,
  ADD COLUMN IF NOT EXISTS `account_number`            varchar(50)                                       NULL,
  ADD COLUMN IF NOT EXISTS `bank_name`                 varchar(50)                                       NULL,
  ADD COLUMN IF NOT EXISTS `bank_branch_name`          varchar(50)                                       NULL,
  ADD COLUMN IF NOT EXISTS `account_type`              varchar(50)                                       NULL,
  ADD COLUMN IF NOT EXISTS `linkedin_url`              varchar(255)                                      NULL,
  ADD COLUMN IF NOT EXISTS `portfolio_url`             varchar(255)                                      NULL,
  ADD COLUMN IF NOT EXISTS `education_info`            json                                              NULL,
  ADD COLUMN IF NOT EXISTS `previous_experience_info`  json                                              NULL;
