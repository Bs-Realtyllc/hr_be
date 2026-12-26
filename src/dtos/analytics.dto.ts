import { z } from 'zod';
import { isIsoDate } from '../pkg/dateRange';

export const leaveBalanceQuerySchema = z.object({
  /** Defaults to the current year. */
  year: z.coerce.number().int().min(2000).max(2100).optional(),
  departmentId: z.coerce.number().int().positive().optional(),
});
export type LeaveBalanceQuery = z.infer<typeof leaveBalanceQuerySchema>;

export const leaveMonthlyQuerySchema = leaveBalanceQuerySchema.extend({
  /** Leave type key. Defaults to the first type that keeps a balance. */
  leaveType: z.string().trim().min(1).max(50).optional(),
});
export type LeaveMonthlyQuery = z.infer<typeof leaveMonthlyQuerySchema>;

/** Attendance below this % is flagged when Settings → Work Week was never saved (the value that page shows). */
export const DEFAULT_ATTENDANCE_THRESHOLD_PCT = 80;
/** Longest range the timesheet takes. */
export const TIMESHEET_MAX_DAYS = 62;

const isoDate = z.string().refine(isIsoDate, 'Use YYYY-MM-DD').optional();
const year = z.coerce.number().int().min(2000).max(2100).optional();
const month = z.coerce.number().int().min(1).max(12).optional();
/** How many months, ending with the current one. Defaults to 12. */
const months = z.coerce.number().int().min(3).max(36).optional();
const departmentId = z.coerce.number().int().positive().optional();

export const headcountQuerySchema = z.object({ months, departmentId });
export type HeadcountQuery = z.infer<typeof headcountQuerySchema>;

/** from + to, or else year + month; defaults to the current month. */
export const attendanceSummaryQuerySchema = z.object({ from: isoDate, to: isoDate, year, month, departmentId });
export type AttendanceSummaryQuery = z.infer<typeof attendanceSummaryQuerySchema>;

export const overtimeQuerySchema = z.object({ year, month, departmentId });
export type OvertimeQuery = z.infer<typeof overtimeQuerySchema>;

export const internDurationQuerySchema = z.object({ departmentId });
export type InternDurationQuery = z.infer<typeof internDurationQuerySchema>;

/** Defaults to the whole current month. */
export const timesheetQuerySchema = z.object({ from: isoDate, to: isoDate, departmentId });
export type TimesheetQuery = z.infer<typeof timesheetQuerySchema>;

export const salarySheetQuerySchema = z.object({
  year, month, departmentId,
  /** 'intern' = interns only; 'staff' = everyone else. */
  employmentType: z.enum(['staff', 'intern']).optional(),
});
export type SalarySheetQuery = z.infer<typeof salarySheetQuerySchema>;

export const taxSummaryQuerySchema = z.object({ year, month, departmentId });
export type TaxSummaryQuery = z.infer<typeof taxSummaryQuerySchema>;

export const salaryDistributionQuerySchema = z.object({ departmentId });
export type SalaryDistributionQuery = z.infer<typeof salaryDistributionQuerySchema>;

/** from + to, or else the last `months` months. */
export const departmentBreakdownQuerySchema = z.object({ from: isoDate, to: isoDate, months });
export type DepartmentBreakdownQuery = z.infer<typeof departmentBreakdownQuerySchema>;

export const tenureQuerySchema = z.object({ departmentId });
export type TenureQuery = z.infer<typeof tenureQuerySchema>;

/** from + to, or else the last `months` months. */
export const hiresExitsQuerySchema = z.object({ from: isoDate, to: isoDate, months, departmentId });
export type HiresExitsQuery = z.infer<typeof hiresExitsQuerySchema>;

export const appraisalResultsQuerySchema = z.object({
  /** e.g. '2026-H1'; every period when left out. */
  period: z.string().trim().max(20).optional(),
  includeDrafts: z.enum(['true', 'false']).optional().transform((v) => v === 'true'),
  departmentId,
});
export type AppraisalResultsQuery = z.infer<typeof appraisalResultsQuerySchema>;

export const goalStatusQuerySchema = z.object({
  category: z.enum(['individual', 'team', 'company']).optional(),
  departmentId,
});
export type GoalStatusQuery = z.infer<typeof goalStatusQuerySchema>;
