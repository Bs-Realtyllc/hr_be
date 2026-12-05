import { createApiDoc } from '../openapi/create-api-doc';
import {
  attendanceSummaryQuerySchema, attendanceSummaryReportSchema, dailyPunchesQuerySchema, dailyPunchesReportSchema,
  headcountQuerySchema, headcountReportSchema,
  leaveBalanceQuerySchema, leaveBalanceReportSchema, leaveMonthlyQuerySchema, leaveMonthlyReportSchema,
  salarySheetQuerySchema, salarySheetReportSchema,
  departmentBreakdownQuerySchema, departmentBreakdownReportSchema, tenureQuerySchema, tenureReportSchema,
  hiresExitsQuerySchema, hiresExitsReportSchema, salaryDistributionQuerySchema, salaryDistributionReportSchema,
  appraisalResultsQuerySchema, appraisalResultsReportSchema, goalStatusQuerySchema, goalStatusReportSchema,
  overtimeQuerySchema, overtimeReportSchema, taxSummaryQuerySchema, taxSummaryReportSchema,
} from './analytics.dto';

createApiDoc({
  method: 'get',
  path: '/api/analytics/leave-balance',
  tags: ['Analytics'],
  summary: 'Leave balance report',
  description: 'Remaining leave days per balance type for each rostered employee. Admins see everyone; leads see themselves and their direct reports; employees and interns see only their own row.',
  query: leaveBalanceQuerySchema,
  response: leaveBalanceReportSchema,
  auth: true,
  roles: ['admin', 'lead', 'employee', 'intern'],
});

createApiDoc({
  method: 'get',
  path: '/api/analytics/leave-monthly',
  tags: ['Analytics'],
  summary: 'Monthly leave report',
  description: 'One leave type for a year, like a leave sheet: approved days per month for each employee, unpaid days, and for a type that keeps a balance the carried-over, adjusted, earned, taken and remaining days. Admins see everyone; leads see themselves and their direct reports; employees and interns see only their own row.',
  query: leaveMonthlyQuerySchema,
  response: leaveMonthlyReportSchema,
  auth: true,
  roles: ['admin', 'lead', 'employee', 'intern'],
  errors: { 400: 'Unknown leave type' },
});

createApiDoc({
  method: 'get',
  path: '/api/analytics/headcount',
  tags: ['Analytics'],
  summary: 'Headcount report',
  description: 'Current roster by department and status, plus monthly headcount, hires and exits rebuilt from start dates and completed offboardings. Admins see everyone; leads see themselves and their direct reports.',
  query: headcountQuerySchema,
  response: headcountReportSchema,
  auth: true,
  roles: ['admin', 'lead'],
});

createApiDoc({
  method: 'get',
  path: '/api/analytics/attendance-summary',
  tags: ['Analytics'],
  summary: 'Attendance summary report',
  description: 'Attendance % per employee for a date range (from/to), or a month (year/month) when no range is given. Working days are every day except the weekly days off (Settings → Work Week, Saturday by default) minus public holidays; approved leave days are left out of working days; late uses the company work start + grace minutes. Rows below thresholdPct are flagged. Admins (who do not clock in) are excluded. Admins see everyone; leads see themselves and their direct reports.',
  query: attendanceSummaryQuerySchema,
  response: attendanceSummaryReportSchema,
  auth: true,
  roles: ['admin', 'lead'],
});

createApiDoc({
  method: 'get',
  path: '/api/analytics/daily-punches',
  tags: ['Analytics'],
  summary: 'Daily punches report',
  description: 'One row per employee per day they clocked in: first clock-in, last clock-out, shift count, break and worked minutes, late flag, and whether a clock-out was auto-filled. Range defaults to the current month so far; at most 62 days. Days with no punch are not listed. Admins (who do not clock in) are excluded. Admins see everyone; leads see themselves and their direct reports.',
  query: dailyPunchesQuerySchema,
  response: dailyPunchesReportSchema,
  auth: true,
  roles: ['admin', 'lead'],
});

createApiDoc({
  method: 'get',
  path: '/api/analytics/salary-sheet',
  tags: ['Analytics'],
  summary: 'Salary sheet report',
  description: "Gross, deductions and net pay per employee for a month — the same live calculation as /api/payroll/financial-report. Uses each employee's current salary, so past months after a salary change are approximate.",
  query: salarySheetQuerySchema,
  response: salarySheetReportSchema,
  auth: true,
  roles: ['admin'],
});

createApiDoc({
  method: 'get', path: '/api/analytics/department-breakdown', tags: ['Analytics'],
  summary: 'Department breakdown report',
  description: 'Per department: headcount today, plus joins and exits over a date range (from/to, counted up to today), or the last N months when no range is given (from start dates and completed offboardings). Admins see everyone; leads see themselves and their direct reports.',
  query: departmentBreakdownQuerySchema, response: departmentBreakdownReportSchema, auth: true, roles: ['admin', 'lead'],
});

createApiDoc({
  method: 'get', path: '/api/analytics/tenure', tags: ['Analytics'],
  summary: 'Tenure analysis report',
  description: 'Current roster by years since start date: under 1, 1–2, 2–5, 5+ and no start date. Admins see everyone; leads see themselves and their direct reports.',
  query: tenureQuerySchema, response: tenureReportSchema, auth: true, roles: ['admin', 'lead'],
});

createApiDoc({
  method: 'get', path: '/api/analytics/hires-exits', tags: ['Analytics'],
  summary: 'New hires and exits report',
  description: 'Monthly hires and exits with the net change, plus who joined and who left, over a date range (from/to, counted up to today) or the last N months when no range is given. Month counts are built from the same lists, so they always agree. Admins see everyone; leads see themselves and their direct reports.',
  query: hiresExitsQuerySchema, response: hiresExitsReportSchema, auth: true, roles: ['admin', 'lead'],
});

createApiDoc({
  method: 'get', path: '/api/analytics/salary-distribution', tags: ['Analytics'],
  summary: 'Salary distribution report',
  description: 'Histogram of current monthly salaries with median, average and range. Counts only — no names.',
  query: salaryDistributionQuerySchema, response: salaryDistributionReportSchema, auth: true, roles: ['admin'],
});

createApiDoc({
  method: 'get', path: '/api/analytics/appraisal-results', tags: ['Analytics'],
  summary: 'Appraisal results report',
  description: 'Performance reviews with overall and category ratings. Drafts are excluded unless includeDrafts=true. Admins see everyone; leads see themselves and their direct reports.',
  query: appraisalResultsQuerySchema, response: appraisalResultsReportSchema, auth: true, roles: ['admin', 'lead'],
});

createApiDoc({
  method: 'get', path: '/api/analytics/goal-status', tags: ['Analytics'],
  summary: 'Goal status report',
  description: "Goals grouped by the half-year of their due date ('2026-H1'), split into achieved, in progress and missed. Admins see everyone; leads see themselves and their direct reports.",
  query: goalStatusQuerySchema, response: goalStatusReportSchema, auth: true, roles: ['admin', 'lead'],
});

createApiDoc({
  method: 'get',
  path: '/api/analytics/overtime',
  tags: ['Analytics'],
  summary: 'Overtime & caps report',
  description: "Approved overtime hours per employee for a month against the monthly cap (40 h). Pending and not-yet-reconciled planned hours are reported separately and never counted. Admins see everyone; leads see themselves and their direct reports.",
  query: overtimeQuerySchema,
  response: overtimeReportSchema,
  auth: true,
  roles: ['admin', 'lead'],
});

createApiDoc({
  method: 'get',
  path: '/api/analytics/tax-summary',
  tags: ['Analytics'],
  summary: 'Tax (TDS) summary report',
  description: "Per-employee monthly TDS with PAN, annualised gross and estimated annual TDS, for preparing eTDS. Same live payroll figures as the salary sheet: the month's tax-profile TDS when stored, otherwise the bracket estimate on the current annual salary. Also gives the month in Nepali dates and the eTDS due date (day 15 of the Nepali month after pay day).",
  query: taxSummaryQuerySchema,
  response: taxSummaryReportSchema,
  auth: true,
  roles: ['admin'],
});
