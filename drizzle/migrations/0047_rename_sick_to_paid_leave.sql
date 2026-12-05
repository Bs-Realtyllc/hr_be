-- The company calls its one monthly-earned leave "paid leave" (its leave sheet and policy).
-- Only the display name changes: the key stays 'sick', so past requests and balances are untouched.
UPDATE `leave_types` SET `name` = 'Paid Leave' WHERE `key` = 'sick' AND `name` = 'Sick';
