import { createApiDoc } from '../openapi/create-api-doc';
import {
  attendanceSummaryQuerySchema, attendanceSummaryReportSchema,
  headcountQuerySchema, headcountReportSchema,
  leaveBalanceQuerySchema, leaveBalanceReportSchema,
  salarySheetQuerySchema, salarySheetReportSchema,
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
