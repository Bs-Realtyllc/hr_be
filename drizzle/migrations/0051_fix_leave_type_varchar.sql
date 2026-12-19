-- Fix: migration 0050_pay_runs accidentally reverted leave_balances.leave_type
-- from varchar(40) back to a hardcoded enum. Migration 0039_leave_types had
-- deliberately widened the column to varchar so that admin-defined leave type
-- keys (stored in the leave_types table) can be recorded in leave_balances
-- without hitting an enum constraint. 0050 was developed on a stale branch
-- that pre-dated 0039 and re-applied the old enum definition.
-- This migration restores the varchar(40) that 0039 intended.
ALTER TABLE `leave_balances` MODIFY COLUMN `leave_type` varchar(40) NOT NULL;
