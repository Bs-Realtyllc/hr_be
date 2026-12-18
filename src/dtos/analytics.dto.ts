import '../openapi/zod-extend';
import { z } from 'zod';
import { isIsoDate } from '../pkg/dateRange';



export const leaveBalanceQuerySchema = z.object({
  year: z.coerce.number().int().min(2000).max(2100).optional()
    .openapi({ description: 'Balance year. Defaults to the current year.' }),
  departmentId: z.coerce.number().int().positive().optional()
    .openapi({ description: 'Only employees in this department.' }),
});
export type LeaveBalanceQuery = z.infer<typeof leaveBalanceQuerySchema>;

export const leaveMonthlyQuerySchema = leaveBalanceQuerySchema.extend({
  leaveType: z.string().trim().min(1).max(40).optional()
    .openapi({ description: 'Leave type key. Defaults to the first type that keeps a balance.' }),
});
export type LeaveMonthlyQuery = z.infer<typeof leaveMonthlyQuerySchema>;

export const leaveMonthlyRowSchema = z.object({
  employeeId: z.number().int(),
  employeeName: z.string(),
  department: z.string().nullable(),
  designation: z.string().nullable(),
  months: z.array(z.number()).length(12).openapi({ description: 'Approved leave days in each month, January first (half days count 0.5; a leave over a month end is split by date).' }),
  paidMonths: z.array(z.number()).length(12).openapi({ description: 'Of each month’s days, those taken from the balance (paid).' }),
  unpaidMonths: z.array(z.number()).length(12).openapi({ description: 'Of each month’s days, those that were unpaid (a leave’s last days, beyond what was available).' }),
  earnedMonths: z.array(z.number()).length(12).nullable().openapi({ description: 'Days earned in each month (null for types without a balance). With carriedOver, adjustedMonths and paidMonths this gives each month’s opening and closing balance.' }),
  adjustedMonths: z.array(z.number()).length(12).nullable().openapi({ description: 'Starting balance and corrections in each month, by when they were made (null for types without a balance). Sums to adjusted.' }),
  daysOff: z.number().openapi({ description: 'Approved leave days this year (sum of months).' }),
  unpaid: z.number().openapi({ description: 'Of those, days that were unpaid (beyond the balance or allowance, or an unpaid type).' }),
  carriedOver: z.number().nullable().openapi({ description: 'Brought from last year. Null for types without a balance (also below).' }),
  adjusted: z.number().nullable().openapi({ description: 'Starting balance and manual corrections.' }),
  earned: z.number().nullable().openapi({ description: 'Earned this year so far.' }),
  taken: z.number().nullable().openapi({ description: 'Paid days taken from the balance.' }),
  remaining: z.number().nullable().openapi({ description: 'carriedOver + adjusted + earned − taken.' }),
});

export const leaveMonthlyReportSchema = z.object({
  year: z.number().int(),
  leaveType: z.string(),
  leaveTypeName: z.string(),
  keepsBalance: z.boolean(),
  monthsSoFar: z.number().int().openapi({ description: 'Months of the year that have started (12 for past years).' }),
  leaveTypes: z.array(z.object({ key: z.string(), name: z.string(), keepsBalance: z.boolean() })).openapi({ description: 'Types to pick from.' }),
  rows: z.array(leaveMonthlyRowSchema),
}).openapi('LeaveMonthlyReport');

const balanceSchema = z.object({
  total: z.number().openapi({ description: 'Days available so far: carried over + adjustments + earned to date (monthly types earn each month; yearly types get all days on 1 January).' }),
  taken: z.number(),
  remaining: z.number().openapi({ description: 'total − taken. Negative when more was taken than earned (those days were unpaid).' }),
  carriedOver: z.number().openapi({ description: 'Unused days brought from last year.' }),
  adjusted: z.number().openapi({ description: 'Starting balance and manual corrections by an admin (can be negative).' }),
  yearTotal: z.number().openapi({ description: 'Carried over + adjustments + the whole year’s allotment (what it will be by December).' }),
});

export const leaveBalanceRowSchema = z.object({
  employeeId: z.number().int(),
  employeeName: z.string(),
  department: z.string().nullable(),
  designation: z.string().nullable(),
  balances: z.record(z.string(), balanceSchema)
    .openapi({ description: "Keyed by leave type. Types with no stored row yet show the type's allotment with nothing taken. A type limited to women is omitted for men and vice versa (unless days were taken); no recorded gender keeps both." }),
  totalTaken: z.number().int().openapi({ description: 'Days taken this year across the balance types shown.' }),
}).openapi('LeaveBalanceReportRow');

export const leaveBalanceReportSchema = z.object({
  year: z.number().int(),
  leaveTypes: z.array(z.string()).openapi({ description: 'Keys of the active leave types that keep a balance, in display order.' }),
  leaveTypeNames: z.record(z.string(), z.string()).openapi({ description: 'Leave type key → name, for headings.' }),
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
/** Used until an admin sets one in Settings → Work Week. */
export const DEFAULT_ATTENDANCE_THRESHOLD_PCT = 85;

/** 'YYYY-MM-DD', a real calendar date. */
export const isoDateParam = z.string().refine(isIsoDate, { message: 'Must be a date in YYYY-MM-DD form.' });

export const attendanceSummaryQuerySchema = z.object({
  from: isoDateParam.optional()
    .openapi({ description: 'First day, YYYY-MM-DD. Give with "to"; takes precedence over year/month. At most 731 days.' }),
  to: isoDateParam.optional()
    .openapi({ description: 'Last day, YYYY-MM-DD. Days from today on are not counted yet.' }),
  year: z.coerce.number().int().min(2000).max(2100).optional()
    .openapi({ description: 'Without from/to: the month\'s year. Defaults to the current year (Nepal time).' }),
  month: z.coerce.number().int().min(1).max(12).optional()
    .openapi({ description: 'Without from/to: 1–12. Defaults to the current month (Nepal time).' }),
  departmentId: z.coerce.number().int().positive().optional()
    .openapi({ description: 'Only employees in this department.' }),
});
export type AttendanceSummaryQuery = z.infer<typeof attendanceSummaryQuerySchema>;

export const attendanceSummaryReportSchema = z.object({
  from: z.string().openapi({ description: 'First day counted, YYYY-MM-DD.' }),
  to: z.string().openapi({ description: 'Last day counted — the end of the range, or yesterday if the range runs to today or later.' }),
  requestedTo: z.string().openapi({ description: 'End of the range asked for, YYYY-MM-DD.' }),
  thresholdPct: z.number().openapi({ description: 'Attendance below this % is flagged (Settings → Work Week, default 85).' }),
  lateTracking: z.boolean().openapi({ description: 'False until company work hours are set; nobody is marked late then.' }),
  holidays: z.number().int().openapi({ description: 'Public holidays on working days (not weekly days off) inside the period.' }),
  weeklyOffDays: z.array(z.number().int()).openapi({ description: 'Weekly days off from Settings → Work Week: 0 = Sunday … 6 = Saturday.', example: [6] }),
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

// ── Daily Punches ──
/** Longest date range the Monthly Timesheet takes, in days. */
export const TIMESHEET_MAX_DAYS = 62;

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
    salarySet: z.boolean().openapi({ description: 'False when no salary was in effect that month (never entered, or cleared); baseSalary is then 0.' }),
    baseSalary: z.number().openapi({ description: 'Monthly equivalent of the salary in effect at the end of the month. Months before the first recorded salary use that first salary.' }),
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

export const departmentBreakdownQuerySchema = z.object({
  from: isoDateParam.optional()
    .openapi({ description: 'First day, YYYY-MM-DD. Give with "to"; takes precedence over months. At most 731 days.' }),
  to: isoDateParam.optional()
    .openapi({ description: 'Last day, YYYY-MM-DD. Counted up to today at most.' }),
  months: monthsParam,
});
export type DepartmentBreakdownQuery = z.infer<typeof departmentBreakdownQuerySchema>;
export const departmentBreakdownReportSchema = z.object({
  from: z.string().openapi({ description: 'First day counted, YYYY-MM-DD.' }),
  to: z.string().openapi({ description: 'Last day counted — the end of the range, or today if that is earlier.' }),
  asOf: z.string().openapi({ description: 'Today (Nepal time); headcount is as of this day.' }),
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

export const hiresExitsQuerySchema = z.object({
  from: isoDateParam.optional()
    .openapi({ description: 'First day, YYYY-MM-DD. Give with "to"; takes precedence over months. At most 731 days.' }),
  to: isoDateParam.optional()
    .openapi({ description: 'Last day, YYYY-MM-DD. Counted up to today at most.' }),
  months: monthsParam,
  departmentId: departmentParam,
});
export type HiresExitsQuery = z.infer<typeof hiresExitsQuerySchema>;
export const hiresExitsReportSchema = z.object({
  from: z.string().openapi({ description: 'First day counted, YYYY-MM-DD.' }),
  to: z.string().openapi({ description: 'Last day counted — the end of the range, or today if that is earlier.' }),
  asOf: z.string().openapi({ description: 'Today (Nepal time).' }),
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

// ── Overtime & Caps ──
export const overtimeQuerySchema = z.object({
  year: z.coerce.number().int().min(2000).max(2100).optional()
    .openapi({ description: 'Defaults to the current year (Nepal time).' }),
  month: z.coerce.number().int().min(1).max(12).optional()
    .openapi({ description: '1–12. Defaults to the current month (Nepal time).' }),
  departmentId: z.coerce.number().int().positive().optional()
    .openapi({ description: 'Only employees in this department.' }),
});
export type OvertimeQuery = z.infer<typeof overtimeQuerySchema>;

export const internDurationQuerySchema = z.object({
  departmentId: z.coerce.number().int().positive().optional()
    .openapi({ description: 'Only interns in this department.' }),
});
export type InternDurationQuery = z.infer<typeof internDurationQuerySchema>;

export const internDurationReportSchema = z.object({
  asOf: z.string().openapi({ description: 'Today (Nepal time), YYYY-MM-DD: days are counted up to here.' }),
  absencesFrom: z.string().nullable().openapi({
    description: 'First clock-in anyone made: absences only count from here (no attendance data before). Null = none yet.',
  }),
  rows: z.array(z.object({
    employeeId: z.number().int(),
    employeeName: z.string(),
    department: z.string().nullable(),
    joiningDate: z.string().nullable().openapi({ description: 'Employee start date; null when not set (days can\'t be counted).' }),
    internshipDays: z.number().int().openapi({ description: 'Internship length; 90 unless HR extended it.' }),
    calendarDays: z.number().int().openapi({ description: 'Calendar days from joining to the end day, both counted.' }),
    leaveDays: z.number().openapi({ description: 'Approved leave days (half day = 0.5), as in the Monthly Timesheet.' }),
    absentDays: z.number().int().openapi({ description: 'Absent days, as in the Monthly Timesheet, from absencesFrom on.' }),
    daysCompleted: z.number().openapi({ description: 'calendarDays − leaveDays − absentDays.' }),
    daysRemaining: z.number().openapi({ description: 'internshipDays − daysCompleted, never below 0.' }),
    endDate: z.string().nullable().openapi({ description: 'Last day counted: the last working day if they left, else today.' }),
    status: z.enum(['active', 'completed', 'converted', 'terminated']),
  }).openapi('InternDurationRow')),
}).openapi('InternDurationReport');

export const timesheetQuerySchema = z.object({
  from: isoDateParam.optional()
    .openapi({ description: `First day, YYYY-MM-DD. Give with "to". At most ${TIMESHEET_MAX_DAYS} days. Defaults to the whole current month (Nepal time).` }),
  to: isoDateParam.optional()
    .openapi({ description: 'Last day, YYYY-MM-DD.' }),
  departmentId: z.coerce.number().int().positive().optional()
    .openapi({ description: 'Only employees in this department.' }),
});
export type TimesheetQuery = z.infer<typeof timesheetQuerySchema>;

export const timesheetReportSchema = z.object({
  from: z.string().openapi({ description: 'First day, YYYY-MM-DD.' }),
  to: z.string().openapi({ description: 'Last day, YYYY-MM-DD.' }),
  lateTracking: z.boolean().openapi({ description: 'False until company work hours are set; nobody is marked late then.' }),
  employees: z.array(z.object({
    employeeId: z.number().int(),
    employeeName: z.string(),
    designation: z.string().nullable().openapi({ description: 'The template\'s "Role".' }),
    department: z.string().nullable().openapi({ description: 'On screen only; not in the Excel template.' }),
    regularHours: z.number().openapi({ description: 'totalHours − overtimeHours (overtime is already inside clocked time).' }),
    overtimeHours: z.number().openapi({ description: 'Approved overtime with a work date in the range, as in the Overtime & Caps report; pending excluded.' }),
    totalHours: z.number().openapi({ description: 'Worked hours in the range (clocked time minus breaks), as in Daily Punches.' }),
  }).openapi('TimesheetEmployee')).openapi({ description: 'Every rostered employee, by name — listed on each day sheet even with no punch.' }),
  days: z.array(z.object({
    employeeId: z.number().int(),
    date: z.string().openapi({ description: 'YYYY-MM-DD.' }),
    firstIn: z.string().openapi({ description: 'Time In: earliest clock-in, ISO timestamp.' }),
    lunchOut: z.string().nullable().openapi({ description: 'First "Lunch" pause start, ISO timestamp.' }),
    lunchIn: z.string().nullable().openapi({ description: 'That pause\'s resume, ISO timestamp.' }),
    lastOut: z.string().nullable().openapi({ description: 'Time Out: latest clock-out; null while a shift is open.' }),
    stillClockedIn: z.boolean(),
    clockOutEstimated: z.boolean().openapi({
      description: 'A clock-out that day was guessed by the auto-close job (set to 23:59:59 Nepal time), not clicked — lastOut and worked time are unreliable.',
    }),
    shifts: z.number().int().openapi({ description: 'Clock-ins that day (split shifts). On screen only.' }),
    breakMinutes: z.number().int().openapi({ description: 'Total paused time, lunch included. On screen only.' }),
    workedMinutes: z.number().int().openapi({
      description: 'Clocked time minus pauses; closed desktop shifts count verified (screenshot-backed) time only, as in the Attendance tab.',
    }),
    late: z.boolean().openapi({ description: 'First clock-in after company work start + grace minutes. On screen only.' }),
    sources: z.array(z.enum(['web', 'desktop'])).openapi({ description: 'Where the day\'s shifts were clocked. On screen only.' }),
    taskDetail: z.string().nullable().openapi({ description: 'One line from that day\'s stand-up, at most 80 characters.' }),
  }).openapi('TimesheetDay')).openapi({ description: 'One entry per employee per day they clocked in, oldest first.' }),
  statuses: z.array(z.object({
    employeeId: z.number().int(),
    date: z.string().openapi({ description: 'YYYY-MM-DD.' }),
    kind: z.enum(['not_joined', 'holiday', 'weekly_off', 'leave', 'absent']),
    label: z.string().openapi({ example: 'Leave (Sick Leave)' }),
  }).openapi('TimesheetDayStatus')).openapi({
    description: 'Why an employee has no punch on a day, same rules as Attendance Summary: before start date → not_joined; '
      + 'public holiday → holiday; weekly day off → weekly_off; approved leave (half day included) → leave; otherwise absent, '
      + 'but only for days before today (Nepal time). Days with a punch, and today/future days with no reason, are not listed.',
  }),
}).openapi('TimesheetReport');

export const overtimeReportSchema = z.object({
  from: z.string().openapi({ description: 'First day of the month, YYYY-MM-DD.' }),
  to: z.string().openapi({ description: 'Last day of the month, YYYY-MM-DD.' }),
  capHours: z.number().openapi({ description: 'Monthly overtime cap per employee, from Settings → Work Week (40 by default).' }),
  rows: z.array(z.object({
    employeeId: z.number().int(),
    employeeName: z.string(),
    department: z.string().nullable(),
    designation: z.string().nullable(),
    hours: z.number().openapi({ description: "Approved overtime hours: 'worked' requests, and 'planned' ones once reconciled (actual hours)." }),
    pendingHours: z.number().openapi({ description: 'Requested, not yet reviewed. Not counted toward the cap.' }),
    awaitingHours: z.number().openapi({ description: "Approved 'planned' hours not yet reconciled against clocked time. Not counted toward the cap." }),
    overCapBy: z.number(),
    exceeded: z.boolean(),
  })).openapi({ description: 'Only employees with any overtime in the month, most hours first.' }),
}).openapi('OvertimeReport');

// ── Tax Summary ──
export const taxSummaryQuerySchema = z.object({
  year: z.coerce.number().int().min(2000).max(2100).optional()
    .openapi({ description: 'Defaults to the current year (Nepal time).' }),
  month: z.coerce.number().int().min(1).max(12).optional()
    .openapi({ description: '1–12. Defaults to the current month (Nepal time).' }),
  departmentId: z.coerce.number().int().positive().optional()
    .openapi({ description: 'Only employees in this department.' }),
});
export type TaxSummaryQuery = z.infer<typeof taxSummaryQuerySchema>;

const bsDateSchema = z.object({
  year: z.number().int(),
  month: z.number().int().openapi({ description: '1–12, Baisakh = 1.' }),
  day: z.number().int(),
  monthName: z.string(),
  label: z.string().openapi({ example: '15 Magh 2083' }),
});

export const taxSummaryReportSchema = z.object({
  year: z.number().int(),
  month: z.number().int(),
  periodBs: z.object({ from: bsDateSchema, to: bsDateSchema })
    .openapi({ description: 'The AD month expressed in Nepali dates.' }),
  etds: z.object({
    payDate: z.string().openapi({ description: 'Last day of the AD month, YYYY-MM-DD — when salary and its TDS are paid.' }),
    payDateBs: bsDateSchema,
    dueDate: z.string().openapi({ description: 'eTDS due date, YYYY-MM-DD.' }),
    dueDateBs: bsDateSchema,
    dueDay: z.number().int().openapi({ description: 'Day of the following Nepali month the deposit is due on.' }),
  }),
  rows: z.array(z.object({
    employeeId: z.number().int(),
    employeeName: z.string(),
    designation: z.string().nullable(),
    department: z.string().nullable(),
    panNo: z.string().nullable().openapi({ description: 'Null when no PAN is on file — needed for eTDS filing.' }),
    monthlyGross: z.number().openapi({ description: "The month's base salary + overtime, as on the Salary Sheet." }),
    annualisedGross: z.number().openapi({ description: 'monthlyGross × 12' }),
    monthlyTds: z.number().openapi({ description: "The month's TDS, as on the Salary Sheet." }),
    estimatedAnnualTds: z.number().openapi({ description: 'monthlyTds × 12' }),
    taxSource: z.enum(['profile', 'estimate'])
      .openapi({ description: "'profile' = TDS stored on the tax profile for this month; 'estimate' = bracket estimate on the annual salary." }),
  }).openapi('TaxSummaryRow')),
}).openapi('TaxSummaryReport');
