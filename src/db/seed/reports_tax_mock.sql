-- =============================================================
--  Mock PANs and tax profiles for Reports → Tax Summary (local dev only)
--
--  1. Gives a 9-digit mock PAN (6000000xx) to active employees who have
--     none — except Bikash Thapa, left blank so "Missing PAN" shows.
--  2. Stores December 2026 TDS on the tax profile for two employees, so the
--     report shows both "Tax profile" and "Estimated" sources.
--
--  Safe to re-run. Never overwrites an existing PAN.
--
--  Run:  mysql -u <user> -p <db> < src/db/seed/reports_tax_mock.sql
--  Undo: DELETE FROM employee_tax_profiles WHERE panNo LIKE '6000000%';
--        UPDATE employees SET panNo = NULL WHERE panNo LIKE '6000000%';
-- =============================================================

UPDATE employees
SET panNo = CONCAT('6000000', LPAD(id, 2, '0'))
WHERE (panNo IS NULL OR panNo = '')
  AND status NOT IN ('onboarding', 'terminated')
  AND name <> 'Bikash Thapa';

DELETE FROM employee_tax_profiles WHERE panNo LIKE '6000000%';

INSERT INTO employee_tax_profiles (panNo, month, year, amount, tax_amount, tax_perc)
SELECT e.panNo, 12, 2026, p.amount, p.tax_amount, p.tax_perc
FROM (
            SELECT 'Sita Karki' AS name, 240000 AS amount, 52000 AS tax_amount, 21.67 AS tax_perc
  UNION ALL SELECT 'Maya Rai',          75000,            6500,               8.67
) p
JOIN employees e ON e.name = p.name AND e.panNo LIKE '6000000%';
