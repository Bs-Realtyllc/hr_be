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
