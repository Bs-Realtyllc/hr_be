import { z } from 'zod';
import AppError from '../pkg/AppError';

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'must be a date in YYYY-MM-DD format');

// active = clocked in that day; on_leave = approved leave; absent = a past working
// day with no clock-in and no leave; inactive = weekly day off, public holiday, or
// no clock-in yet today.
export const DAILY_ATTENDANCE_STATUSES = ['active', 'inactive', 'on_leave', 'absent'] as const;
export type DailyAttendanceStatus = (typeof DAILY_ATTENDANCE_STATUSES)[number];

const myDailyAttendanceQuerySchema = z.object({
  from: isoDate,
  to: isoDate,
  status: z.enum(DAILY_ATTENDANCE_STATUSES).optional(),
  sortDir: z.enum(['asc', 'desc']).default('desc'),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(31),
});

const dailyAttendanceQuerySchema = myDailyAttendanceQuerySchema.extend({
  employeeId: z.coerce.number().int().min(1).optional(),
  departmentId: z.coerce.number().int().min(1).optional(),
  search: z.string().trim().max(100).optional(),
});
export type DailyAttendanceQuery = z.infer<typeof dailyAttendanceQuerySchema>;

// Filter dropdowns send "" for "no filter".
function withoutBlanks(query: unknown): Record<string, unknown> {
  return Object.fromEntries(Object.entries(query ?? {}).filter(([, value]) => value !== ''));
}

export function toDailyAttendanceQuery(query: unknown): DailyAttendanceQuery {
  return validateDaily(dailyAttendanceQuerySchema, query);
}

export function toMyDailyAttendanceQuery(query: unknown): DailyAttendanceQuery {
  return validateDaily(myDailyAttendanceQuerySchema, query);
}

function validateDaily(schema: z.ZodTypeAny, query: unknown): DailyAttendanceQuery {
  const result = schema.safeParse(withoutBlanks(query));
  if (result.success) return result.data as DailyAttendanceQuery;
  const issue = result.error.issues[0];
  throw new AppError(`${issue.path.join('.')}: ${issue.message}`, 400);
}
