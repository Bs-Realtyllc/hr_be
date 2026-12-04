import { createApiDoc } from '../openapi/create-api-doc';
import {
  attendanceSummaryQuerySchema, attendanceSummaryReportSchema,
  headcountQuerySchema, headcountReportSchema,
  leaveBalanceQuerySchema, leaveBalanceReportSchema,
  salarySheetQuerySchema, salarySheetReportSchema,
  departmentBreakdownQuerySchema, departmentBreakdownReportSchema, tenureQuerySchema, tenureReportSchema,
  hiresExitsQuerySchema, hiresExitsReportSchema, salaryDistributionQuerySchema, salaryDistributionReportSchema,
  appraisalResultsQuerySchema, appraisalResultsReportSchema, goalStatusQuerySchema, goalStatusReportSchema,
} from './analytics.dto';

createApiDoc({
  method: 'get',
  path: '/api/analytics/leave-balance',
  tags: ['Analytics'],
  summary: 'Leave balance report',
  description: 'Remaining leave days per balance type for each rostered employee. Admins see everyone; leads see themselves and their direct reports.',
  query: leaveBalanceQuerySchema,
  response: leaveBalanceReportSchema,
  auth: true,
  roles: ['admin', 'lead'],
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
  description: 'Attendance % per employee for a month. Working days are Sunday–Friday minus public holidays; approved leave days are left out of working days; late uses the company work start + grace minutes. Rows below thresholdPct are flagged. Admins (who do not clock in) are excluded. Admins see everyone; leads see themselves and their direct reports.',
  query: attendanceSummaryQuerySchema,
  response: attendanceSummaryReportSchema,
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
  description: 'Per department: headcount today, plus joins and exits over the period (from start dates and completed offboardings). Admins see everyone; leads see themselves and their direct reports.',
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
  description: 'Monthly hires and exits with the net change, plus who joined and who left. Admins see everyone; leads see themselves and their direct reports.',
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
