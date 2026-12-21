import '../openapi/zod-extend';
import { z } from 'zod';
import AppError from '../pkg/AppError';

export const clockStatusSchema = z
  .enum(['idle', 'running', 'paused', 'done'])
  .openapi('ClockStatus', {
    description: 'idle = no clock-in record for the date, running = clocked in, paused = a pause has no resume yet, done = clocked out.',
  });

export const clockInBodySchema = z
  .object({
    lat: z.number().optional(),
    lng: z.number().optional(),
    source: z.enum(['web', 'desktop']).optional().openapi({ description: "Defaults to 'web' unless exactly 'desktop' is sent." }),
  })
  .openapi('ClockInRequest');

export const clockOutBodySchema = z.object({ lat: z.number().optional(), lng: z.number().optional() }).openapi('ClockOutRequest');

export const clockInResponseSchema = z
  .object({ message: z.string().openapi({ example: 'clock in sucessfull' }), clockInTime: z.string().datetime() })
  .openapi('ClockInResponse');

const clockRecordSchema = z
  .object({
    id: z.number().int().openapi({ example: 101 }),
    employeeId: z.number().int().openapi({ example: 7 }),
    clockDate: z.string().openapi({ example: '2026-10-20' }),
    clockIn: z.string().datetime(),
    clockOut: z.string().datetime().nullable(),
  })
  .openapi('ClockRecord', { description: 'A row from employee_daily_clock.' });

export const clockOutResponseSchema = z
  .object({ message: z.string().openapi({ example: 'clock out sucessfull' }), result: clockRecordSchema })
  .openapi('ClockOutResponse');

export const clockPauseBodySchema = z
  .object({
    reason: z.string().trim().min(1, 'reason is required').openapi({ example: 'Lunch break' }),
    source: z.enum(['manual', 'idle_auto']).optional().openapi({ description: "Defaults to 'manual' unless exactly 'idle_auto' is sent." }),
  })
  .openapi('ClockPauseReasonRequest');

const clockPauseSchema = z
  .object({
    id: z.number().int().openapi({ example: 55 }),
    clockId: z.number().int().openapi({ example: 101 }),
    pause: z.string().datetime(),
    resume: z.string().datetime().nullable().openapi({ description: 'null while the clock is still paused.' }),
    reason: z.string().nullable().openapi({ example: 'Lunch break' }),
    createdAt: z.string().datetime(),
  })
  .openapi('ClockPause', { description: 'A row from employee_clock_pauses.' });

export const clockPauseListResponseSchema = z
  .object({
    message: z.string().openapi({ example: 'Clock Paused Sucessfully' }),
    result: z.array(clockPauseSchema).openapi({ description: "All pause rows for the day's clock record." }),
  })
  .openapi('ClockPauseListResponse');

export const clockResumeResponseSchema = z
  .object({ result: z.array(clockPauseSchema).openapi({ description: "All pause rows for the day's clock record." }) })
  .openapi('ClockResumeResponse');

export const idlePromptBodySchema = z
  .object({ responseSeconds: z.coerce.number().positive() })
  .openapi('IdlePromptRequest');

const clockPauseEntrySchema = z
  .object({
    id: z.number().int().nullable().openapi({ description: 'null when the day has no pauses.' }),
    pause: z.string().datetime().nullable(),
    resume: z.string().datetime().nullable(),
    reason: z.string().nullable(),
    pauseDuration: z.number().int().nullable().openapi({
      description: 'Seconds. Measured to the resume time, or to clock-out if never resumed. null while still paused and not clocked out.',
    }),
  })
  .openapi('ClockPauseEntry', { description: "Pause entry inside the current user's clock summary." });

const clockSummarySchema = z
  .object({
    status: clockStatusSchema,
    clockIn: z.string().datetime().nullable(),
    clockOut: z.string().datetime().nullable(),
    totalPauseDuration: z.number().int().openapi({ description: 'Total paused seconds for the date.', example: 1800 }),
    employeeId: z.number().int().nullable(),
    pauses: z.array(clockPauseEntrySchema),
  })
  .openapi('ClockSummary');

export const clockSummaryResponseSchema = z.object({ result: clockSummarySchema }).openapi('ClockSummaryResponse');

const clockTodayPauseSchema = z
  .object({ pause: z.string().datetime(), resume: z.string().datetime().nullable(), reason: z.string().nullable() })
  .openapi('ClockTodayPause', { description: 'Pause entry in the team view. pauseDuration is not included here.' });

const clockTodayEntrySchema = z
  .object({
    employeeId: z.number().int(),
    name: z.string(),
    email: z.string().email(),
    address: z.string().nullable(),
    profilePicture: z.string().nullable(),
    phone: z.string().nullable(),
    clockId: z.number().int(),
    clockIn: z.string().datetime(),
    clockOut: z.string().datetime().nullable(),
    clockDate: z.string(),
    pauses: z.array(clockTodayPauseSchema),
    status: z.enum(['running', 'paused', 'done']),
  })
  .openapi('ClockTodayEntry');

export const clockTodayResponseSchema = z.object({ result: z.array(clockTodayEntrySchema) }).openapi('ClockTodayResponse');

const attendancePauseSchema = z
  .object({
    clockId: z.number().int(),
    pause: z.string().datetime(),
    resume: z.string().datetime().nullable(),
    reason: z.string().nullable(),
    pauseDuration: z.number().int().nullable().openapi({ description: 'Seconds.' }),
  })
  .openapi('AttendancePause');

const attendanceRecordSchema = z
  .object({
    clockId: z.number().int(),
    employeeId: z.number().int(),
    name: z.string(),
    email: z.string().email(),
    address: z.string().nullable(),
    profilePicture: z.string().nullable(),
    phone: z.string().nullable(),
    clockIn: z.string().datetime(),
    clockOut: z.string().datetime().nullable(),
    clockDate: z.string(),
    pauses: z.array(attendancePauseSchema),
    totalPauseDuration: z.number().int().openapi({ description: 'Sum of pauseDuration in seconds.', example: 1800 }),
  })
  .openapi('AttendanceRecord');

const attendancePaginationSchema = z
  .object({
    page: z.number().int().openapi({ example: 1 }),
    limit: z.number().int().openapi({ example: 20 }),
    total: z.number().int().openapi({ description: 'Total matching clock records.', example: 134 }),
    totalPages: z.number().int().openapi({ example: 7 }),
  })
  .openapi('AttendancePagination');

export const attendanceResponseSchema = z
  .object({ data: z.array(attendanceRecordSchema), pagination: attendancePaginationSchema })
  .openapi('AttendanceResponse');

export const attendanceQuerySchema = z.object({
  employeeId: z.number().int().min(1).optional().openapi({ description: 'Filter to one employee.' }),
  startDate: z.string().optional().openapi({ description: 'Inclusive lower bound on clockDate.' }),
  endDate: z.string().optional().openapi({ description: 'Inclusive upper bound on clockDate.' }),
  page: z.number().int().min(1).optional().openapi({ default: 1 }),
  limit: z.number().int().min(1).max(100).optional().openapi({ description: 'Values above 100 are capped at 100.', default: 20 }),
  sortDir: z.enum(['asc', 'desc']).optional().openapi({ description: 'Sorted by clock-in time.', default: 'desc' }),
});

export const clockRangeQuerySchema = z
  .object({
    from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).openapi({ description: 'Inclusive start date, YYYY-MM-DD.', example: '2026-12-01' }),
    to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).openapi({ description: 'Inclusive end date, YYYY-MM-DD. Must be on or after `from`.', example: '2026-12-07' }),
  })
  .openapi('ClockRangeQuery');

export const clockScopedRangeQuerySchema = clockRangeQuerySchema.extend({
  scope: z.literal('me').optional().openapi({ description: 'Send `me` to get only your own time. Matters for admin and lead, who otherwise get everyone.' }),
});

export const clockStatsResponseSchema = z
  .object({
    total_minutes: z.number().int().openapi({ description: 'active_minutes + break_minutes.', example: 2520 }),
    active_minutes: z.number().int().openapi({ example: 2280 }),
    break_minutes: z.number().int().openapi({ example: 240 }),
    overtime_minutes: z.number().int().openapi({
      description: 'Approved overtime with a work date in the range (planned overtime counts once reconciled). Already part of active_minutes, not on top of it.',
      example: 240,
    }),
  })
  .openapi('ClockStats');

export const clockChartPointSchema = z
  .object({
    date: z.string().openapi({ description: 'clock_date, YYYY-MM-DD.', example: '2026-12-01' }),
    active_minutes: z.number().int().openapi({ example: 456 }),
    break_minutes: z.number().int().openapi({ example: 48 }),
  })
  .openapi('ClockChartPoint');

export const clockChartResponseSchema = z.array(clockChartPointSchema).openapi('ClockChart');

export const DAILY_ATTENDANCE_STATUSES = ['active', 'inactive', 'on_leave', 'absent'] as const;
export const dailyAttendanceStatusSchema = z.enum(DAILY_ATTENDANCE_STATUSES).openapi('DailyAttendanceStatus', {
  description:
    'active = clocked in that day; on_leave = approved leave; absent = a past working day with no clock-in and no leave; inactive = weekly day off, public holiday, or no clock-in yet today.',
});
export type DailyAttendanceStatus = z.infer<typeof dailyAttendanceStatusSchema>;

export const myDailyAttendanceQuerySchema = clockRangeQuerySchema.extend({
  status: dailyAttendanceStatusSchema.optional(),
  sortDir: z.enum(['asc', 'desc']).default('desc').openapi({ description: 'By date.' }),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(31),
});

export const dailyAttendanceQuerySchema = myDailyAttendanceQuerySchema.extend({
  employeeId: z.coerce.number().int().min(1).optional().openapi({ description: 'Numeric employee id.' }),
  departmentId: z.coerce.number().int().min(1).optional(),
  search: z.string().trim().max(100).optional().openapi({ description: 'Part of a name or company employee ID (GITGI-007).' }),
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

export const dailyAttendanceRowSchema = z
  .object({
    employee_id: z.number().int().openapi({ description: 'Numeric employee id.', example: 7 }),
    employee_code: z.string().nullable().openapi({ description: 'Company employee ID.', example: 'GITGI-007' }),
    name: z.string().openapi({ example: 'Sita Sharma' }),
    department: z.string().nullable().openapi({ example: 'Engineering' }),
    date: z.string().openapi({ example: '2026-12-01' }),
    clock_in: z.string().datetime().nullable().openapi({ description: "The day's first clock-in." }),
    clock_out: z.string().datetime().nullable().openapi({ description: "The day's last clock-out; null while still clocked in." }),
    break_count: z.number().int().openapi({ example: 2 }),
    break_minutes: z.number().int().openapi({ example: 60 }),
    active_minutes: z.number().int().openapi({ example: 480 }),
    overtime_minutes: z.number().int().openapi({ description: 'Approved overtime for the day; already part of active_minutes.', example: 60 }),
    total_minutes: z.number().int().openapi({ description: 'active_minutes + break_minutes.', example: 540 }),
    is_late: z.boolean(),
    status: dailyAttendanceStatusSchema,
    note: z.string().nullable().openapi({ description: 'Why there is no clock-in, when known.', example: 'Holiday (Dashain)' }),
  })
  .openapi('DailyAttendanceRow');

export const dailyAttendanceResponseSchema = z
  .object({ data: z.array(dailyAttendanceRowSchema), pagination: attendancePaginationSchema })
  .openapi('DailyAttendanceResponse');
