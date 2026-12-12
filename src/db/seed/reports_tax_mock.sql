-- =============================================================
--  Mock PANs and tax profiles for Reports → Tax Summary (local dev only)
--
--  1. Gives a 9-digit mock PAN (6000000xx) to active employees who have
--     none — except Prem (premkathayat13@gmail.com), left blank so "Missing PAN" shows.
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
  AND email <> 'premkathayat13@gmail.com';

DELETE FROM employee_tax_profiles WHERE panNo LIKE '6000000%';

INSERT INTO employee_tax_profiles (panNo, month, year, amount, tax_amount, tax_perc)
SELECT e.panNo, 12, 2026, p.amount, p.tax_amount, p.tax_perc
FROM (
            SELECT 'ramchandra@gitgi.com' AS email, 280000 AS amount, 64000 AS tax_amount, 22.86 AS tax_perc
  UNION ALL SELECT 'jasmine@gitgi.com',          25000,             250,               1.00
) p
JOIN employees e ON e.email = p.email AND e.panNo LIKE '6000000%';
