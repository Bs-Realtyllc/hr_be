import '../openapi/zod-extend';
import { z } from 'zod';

// Leave types that have a yearly balance (keys of employeeRepo.DEFAULT_LEAVE_ALLOTMENT).
export const BALANCE_LEAVE_TYPES = ['sick', 'bereavement', 'maternity', 'paternity'] as const;

export const leaveBalanceQuerySchema = z.object({
  year: z.coerce.number().int().min(2000).max(2100).optional()
    .openapi({ description: 'Balance year. Defaults to the current year.' }),
  departmentId: z.coerce.number().int().positive().optional()
    .openapi({ description: 'Only employees in this department.' }),
});
export type LeaveBalanceQuery = z.infer<typeof leaveBalanceQuerySchema>;

const balanceSchema = z.object({
  total: z.number().int(),
  taken: z.number().int(),
  remaining: z.number().int(),
});

export const leaveBalanceRowSchema = z.object({
  employeeId: z.number().int(),
  employeeName: z.string(),
  department: z.string().nullable(),
  designation: z.string().nullable(),
  balances: z.record(z.string(), balanceSchema)
    .openapi({ description: 'Keyed by leave type. Types with no stored row yet show the default allotment with nothing taken.' }),
}).openapi('LeaveBalanceReportRow');

export const leaveBalanceReportSchema = z.object({
  year: z.number().int(),
  leaveTypes: z.array(z.enum(BALANCE_LEAVE_TYPES)),
  rows: z.array(leaveBalanceRowSchema),
}).openapi('LeaveBalanceReport');

// ── Headcount ──
export const headcountQuerySchema = z.object({
  months: z.coerce.number().int().min(3).max(36).optional()
    .openapi({ description: 'How many months of history, ending with the current month. Defaults to 12.' }),
  departmentId: z.coerce.number().int().positive().optional()
    .openapi({ description: 'Only employees in this department.' }),
});
export type HeadcountQuery = z.infer<typeof headcountQuerySchema>;

export const headcountReportSchema = z.object({
  asOf: z.string().openapi({ description: 'Today (Nepal time), YYYY-MM-DD.' }),
  current: z.object({
    total: z.number().int(),
    byDepartment: z.array(z.object({ department: z.string(), count: z.number().int() })),
    byStatus: z.record(z.string(), z.number().int())
      .openapi({ description: 'Current roster by employee status (active, probation, on_leave, offboarding).' }),
  }),
  trend: z.array(z.object({
    month: z.string().openapi({ description: 'YYYY-MM' }),
    headcount: z.number().int().openapi({ description: 'On the roster at month end (today for the current month).' }),
    hires: z.number().int(),
    exits: z.number().int(),
  })),
  dataGaps: z.object({
    missingStartDate: z.number().int().openapi({ description: 'Counted in every month of the trend.' }),
    missingExitDate: z.number().int().openapi({ description: 'Terminated without a completed offboarding; left out of the trend.' }),
  }),
}).openapi('HeadcountReport');

// ── Attendance Summary ──
export const ATTENDANCE_THRESHOLD_PCT = 85;

export const attendanceSummaryQuerySchema = z.object({
  year: z.coerce.number().int().min(2000).max(2100).optional()
    .openapi({ description: 'Defaults to the current year (Nepal time).' }),
  month: z.coerce.number().int().min(1).max(12).optional()
    .openapi({ description: '1–12. Defaults to the current month (Nepal time).' }),
  departmentId: z.coerce.number().int().positive().optional()
    .openapi({ description: 'Only employees in this department.' }),
});
export type AttendanceSummaryQuery = z.infer<typeof attendanceSummaryQuerySchema>;

export const attendanceSummaryReportSchema = z.object({
  from: z.string().openapi({ description: 'First day counted, YYYY-MM-DD.' }),
  to: z.string().openapi({ description: 'Last day counted — the month end, or yesterday for the current month.' }),
  thresholdPct: z.number(),
  lateTracking: z.boolean().openapi({ description: 'False until company work hours are set; nobody is marked late then.' }),
  holidays: z.number().int().openapi({ description: 'Public holidays (Sun–Fri) inside the period.' }),
  rows: z.array(z.object({
    employeeId: z.number().int(),
    employeeName: z.string(),
    department: z.string().nullable(),
    designation: z.string().nullable(),
    workingDays: z.number().int().openapi({ description: 'Sun–Fri minus holidays and approved leave, from the start date on.' }),
    present: z.number().int(),
    late: z.number().int(),
    leave: z.number().int().openapi({ description: 'Approved leave days not worked; not counted as working days.' }),
    absent: z.number().int(),
    attendancePct: z.number().nullable(),
    belowThreshold: z.boolean(),
  }).openapi('AttendanceSummaryRow')),
}).openapi('AttendanceSummaryReport');

// ── Salary Sheet ──
export const EMPLOYMENT_TYPES = ['staff', 'intern'] as const;

export const salarySheetQuerySchema = z.object({
  year: z.coerce.number().int().min(2000).max(2100).optional()
    .openapi({ description: 'Defaults to the current year (Nepal time).' }),
  month: z.coerce.number().int().min(1).max(12).optional()
    .openapi({ description: '1–12. Defaults to the current month (Nepal time).' }),
  departmentId: z.coerce.number().int().positive().optional()
    .openapi({ description: 'Only employees in this department.' }),
  employmentType: z.enum(EMPLOYMENT_TYPES).optional()
    .openapi({ description: "'intern' = interns only; 'staff' = everyone else." }),
});
export type SalarySheetQuery = z.infer<typeof salarySheetQuerySchema>;

export const salarySheetReportSchema = z.object({
  year: z.number().int(),
  month: z.number().int(),
  rows: z.array(z.object({
    employeeId: z.number().int(),
    employeeName: z.string(),
    designation: z.string().nullable(),
    department: z.string().nullable(),
    role: z.string(),
    baseSalary: z.number().openapi({ description: 'Monthly equivalent of the current salary.' }),
    overtimePay: z.number(),
    grossPay: z.number().openapi({ description: 'baseSalary + overtimePay' }),
    leaveDeduction: z.number(),
    tax: z.number().openapi({ description: "The month's tax profile amount, or the estimated monthly TDS if none is set." }),
    totalDeductions: z.number().openapi({ description: 'leaveDeduction + tax' }),
    netPay: z.number().openapi({ description: 'grossPay − totalDeductions' }),
  }).openapi('SalarySheetRow')),
}).openapi('SalarySheetReport');

// ── People reports ──
const monthsParam = z.coerce.number().int().min(3).max(36).optional()
  .openapi({ description: 'How many months, ending with the current month. Defaults to 12.' });
const departmentParam = z.coerce.number().int().positive().optional()
  .openapi({ description: 'Only employees in this department.' });

const personSchema = z.object({
  employeeId: z.number().int(),
  employeeName: z.string(),
  department: z.string().nullable(),
  designation: z.string().nullable(),
});

export const departmentBreakdownQuerySchema = z.object({ months: monthsParam });
export type DepartmentBreakdownQuery = z.infer<typeof departmentBreakdownQuerySchema>;
export const departmentBreakdownReportSchema = z.object({
  from: z.string(), asOf: z.string(),
  rows: z.array(z.object({
    department: z.string(),
    headcount: z.number().int().openapi({ description: 'On the roster today.' }),
    joined: z.number().int(),
    left: z.number().int(),
    net: z.number().int(),
  })),
  dataGaps: z.object({ missingStartDate: z.number().int(), missingExitDate: z.number().int() }),
}).openapi('DepartmentBreakdownReport');

export const tenureQuerySchema = z.object({ departmentId: departmentParam });
export type TenureQuery = z.infer<typeof tenureQuerySchema>;
export const tenureReportSchema = z.object({
  asOf: z.string(),
  bands: z.array(z.object({ key: z.string(), label: z.string(), count: z.number().int() })),
  averageYears: z.number().nullable().openapi({ description: 'Over employees with a start date.' }),
  rows: z.array(personSchema.extend({
    startDate: z.string().nullable(),
    years: z.number().nullable(),
    band: z.string(),
  })),
}).openapi('TenureReport');

export const hiresExitsQuerySchema = z.object({ months: monthsParam, departmentId: departmentParam });
export type HiresExitsQuery = z.infer<typeof hiresExitsQuerySchema>;
export const hiresExitsReportSchema = z.object({
  from: z.string(), asOf: z.string(),
  trend: z.array(z.object({ month: z.string(), hires: z.number().int(), exits: z.number().int(), net: z.number().int() })),
  hires: z.array(personSchema.extend({ date: z.string() })),
  exits: z.array(personSchema.extend({ date: z.string(), exitType: z.string().nullable() })),
  dataGaps: z.object({ missingStartDate: z.number().int(), missingExitDate: z.number().int() }),
}).openapi('HiresExitsReport');

export const salaryDistributionQuerySchema = z.object({ departmentId: departmentParam });
export type SalaryDistributionQuery = z.infer<typeof salaryDistributionQuerySchema>;
export const salaryDistributionReportSchema = z.object({
  bins: z.array(z.object({ from: z.number(), to: z.number(), count: z.number().int() })),
  stats: z.object({
    count: z.number().int(),
    median: z.number().nullable(), average: z.number().nullable(),
    min: z.number().nullable(), max: z.number().nullable(),
  }),
  missingSalary: z.number().int().openapi({ description: 'Employees with no current salary, left out of the histogram.' }),
}).openapi('SalaryDistributionReport');

// ── Performance reports ──
export const REVIEW_STATUSES = ['draft', 'submitted', 'acknowledged'] as const;

export const appraisalResultsQuerySchema = z.object({
  period: z.string().trim().max(20).optional()
    .openapi({ description: "Review period, e.g. '2026-H1'. Omit for every period." }),
  includeDrafts: z.enum(['true', 'false']).optional().transform(v => v === 'true')
    .openapi({ description: 'Include draft reviews. Defaults to false (submitted + acknowledged only).' }),
  departmentId: departmentParam,
});
export type AppraisalResultsQuery = z.infer<typeof appraisalResultsQuerySchema>;

export const appraisalResultsReportSchema = z.object({
  periods: z.array(z.string()).openapi({ description: 'Every period with a review, newest first — for the filter.' }),
  categories: z.array(z.string()).openapi({ description: 'Category keys that appear in these reviews.' }),
  averageRating: z.number().nullable(),
  rows: z.array(personSchema.extend({
    reviewId: z.number().int(),
    reviewerName: z.string().nullable(),
    period: z.string(),
    overallRating: z.number().nullable(),
    categoryRatings: z.record(z.string(), z.number()),
    status: z.enum(REVIEW_STATUSES),
    submittedAt: z.string().nullable(),
  })),
}).openapi('AppraisalResultsReport');

export const GOAL_CATEGORIES = ['individual', 'team', 'company'] as const;

export const goalStatusQuerySchema = z.object({
  category: z.enum(GOAL_CATEGORIES).optional(),
  departmentId: departmentParam,
});
export type GoalStatusQuery = z.infer<typeof goalStatusQuerySchema>;

export const goalStatusReportSchema = z.object({
  periods: z.array(z.object({
    period: z.string().openapi({ description: "Half-year of the due date ('2026-H1'), or 'No due date'." }),
    total: z.number().int(),
    achieved: z.number().int().openapi({ description: "Status 'completed'." }),
    inProgress: z.number().int().openapi({ description: "Status 'not_started', 'in_progress' or 'at_risk'." }),
    atRisk: z.number().int().openapi({ description: "Of inProgress, how many are 'at_risk'." }),
    missed: z.number().int(),
    achievedPct: z.number().nullable(),
  })),
}).openapi('GoalStatusReport');
