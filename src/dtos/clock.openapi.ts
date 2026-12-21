import { z } from 'zod';
import { createApiDoc } from '../openapi/create-api-doc';
import {
  clockInBodySchema,
  clockOutBodySchema,
  clockInResponseSchema,
  clockOutResponseSchema,
  clockPauseBodySchema,
  clockPauseListResponseSchema,
  clockResumeResponseSchema,
  idlePromptBodySchema,
  clockSummaryResponseSchema,
  clockTodayResponseSchema,
  attendanceResponseSchema,
  attendanceQuerySchema,
  clockScopedRangeQuerySchema,
  dailyAttendanceQuerySchema,
  myDailyAttendanceQuerySchema,
  dailyAttendanceResponseSchema,
  clockStatsResponseSchema,
  clockChartResponseSchema,
} from './clock.dto';

const dateQuery = z.object({ date: z.string().optional().openapi({ description: 'YYYY-MM-DD. Defaults to today in Nepal time (UTC+5:45).' }) });

createApiDoc({
  method: 'post',
  path: '/api/clock/in',
  tags: ['Clock'],
  summary: 'Clock in for today',
  description: "Creates today's clock record for the authenticated user. Only one clock-in per day is allowed. Clock-in is restricted by server-local hour (from 8 AM; see note below).",
  body: clockInBodySchema,
  response: clockInResponseSchema,
  successStatus: 201,
  successDescription: 'Clocked in',
  auth: true,
  errors: { 400: 'Outside the allowed clock-in hours', 409: 'Already clocked in today' },
});

createApiDoc({
  method: 'get',
  path: '/api/clock',
  tags: ['Clock'],
  summary: 'Get my clock status for a date',
  description:
    "Returns the authenticated user's status, clock-in/out times, and pauses for the date. If there is no record, `status` is `idle` and the times are null. Days with no pauses return a single pause entry with all-null fields.",
  query: dateQuery,
  response: clockSummaryResponseSchema,
  successDescription: 'Clock summary',
  auth: true,
});

createApiDoc({
  method: 'post',
  path: '/api/clock/out',
  tags: ['Clock'],
  summary: 'Clock out for today',
  description: "Sets today's clock-out time for the authenticated user.",
  body: clockOutBodySchema,
  response: clockOutResponseSchema,
  successDescription: 'Clocked out',
  auth: true,
  errors: { 404: 'No clock-in record for today', 409: 'Already clocked out today' },
});

createApiDoc({
  method: 'post',
  path: '/api/clock/pause',
  tags: ['Clock'],
  summary: 'Pause the clock',
  description: 'Starts a pause on today\'s clock record. A reason is required, and only one pause can be open at a time.',
  body: clockPauseBodySchema,
  response: clockPauseListResponseSchema,
  successDescription: 'Paused',
  auth: true,
  errors: { 400: 'Already paused, or reason is blank', 409: 'Already clocked out today' },
});

createApiDoc({
  method: 'post',
  path: '/api/clock/idle-prompt',
  tags: ['Clock'],
  summary: 'Start the "still working?" idle prompt',
  description: 'Ground-truth write behind the idle detection flow — see idlePromptStartedAt/idlePromptResponseSeconds. GET /clock already returns these fields for any client to reconcile against.',
  body: idlePromptBodySchema,
  response: z.object({ message: z.string() }),
  successDescription: 'Idle prompt started',
  auth: true,
  errors: { 400: 'responseSeconds must be a positive number' },
});

createApiDoc({
  method: 'post',
  path: '/api/clock/idle-confirm',
  tags: ['Clock'],
  summary: 'Confirm the "still working?" idle prompt',
  description: 'No request body.',
  response: z.object({ message: z.string() }),
  successDescription: 'Idle prompt confirmed',
  auth: true,
});

createApiDoc({
  method: 'post',
  path: '/api/clock/resume',
  tags: ['Clock'],
  summary: 'Resume the clock',
  description: "Closes the currently open pause on today's clock record. No request body.",
  response: clockResumeResponseSchema,
  successDescription: 'Resumed',
  auth: true,
  errors: { 400: 'Clock is not paused, or resume time is before pause time', 409: 'Already clocked out today' },
});

createApiDoc({
  method: 'get',
  path: '/api/clock/all',
  tags: ['Clock'],
  summary: "Everyone's clock records for a date",
  description: 'Returns every employee\'s clock record for the date, with pauses and a derived status. Any authenticated user can call it (no role check).',
  query: dateQuery,
  response: clockTodayResponseSchema,
  successDescription: 'Clock records',
  auth: true,
});

createApiDoc({
  method: 'get',
  path: '/api/clock/attendance',
  tags: ['Clock'],
  summary: 'Paginated attendance history',
  description: 'Clock records for active employees, newest first by default, with each record\'s pauses and total pause time. Pagination counts clock records, not pauses. Any authenticated user can call it (no role check).',
  query: attendanceQuerySchema,
  response: attendanceResponseSchema,
  successDescription: 'Attendance page',
  auth: true,
});

createApiDoc({
  method: 'get',
  path: '/api/clock/attendance/me',
  tags: ['Clock'],
  summary: "The caller's own attendance history",
  description: 'Same as GET /clock/attendance, but employeeId always comes from the token, never the query string.',
  query: attendanceQuerySchema.omit({ employeeId: true }),
  response: attendanceResponseSchema,
  successDescription: 'Attendance page',
  auth: true,
});

const dailyRules =
  'Days off are included, with a status and a note saying why; future days and days before the person joined are left out. Several shifts on one day are combined. The range can be at most 366 days.';
const dailyErrors = { 400: 'Missing or invalid from/to or filter, or a range over 366 days' };

createApiDoc({
  method: 'get',
  path: '/api/clock/attendance/daily',
  tags: ['Clock'],
  summary: "Everyone's attendance, one row per day",
  description: `Admin or lead. One row per employee per day, with filters. Admins only appear on days they clocked in. ${dailyRules}`,
  query: dailyAttendanceQuerySchema,
  response: dailyAttendanceResponseSchema,
  successDescription: 'Attendance days',
  auth: true,
  roles: ['admin', 'lead'],
  errors: dailyErrors,
});

createApiDoc({
  method: 'get',
  path: '/api/clock/attendance/daily/me',
  tags: ['Clock'],
  summary: "The caller's own attendance, one row per day",
  description: `Any authenticated user. ${dailyRules}`,
  query: myDailyAttendanceQuerySchema,
  response: dailyAttendanceResponseSchema,
  successDescription: 'Attendance days',
  auth: true,
  errors: dailyErrors,
});

const clockRangeScope =
  'Admin and lead get the total across every employee, or only their own with `scope=me`; employee and intern get only their own time. Active time follows the attendance-list policy: a closed desktop shift counts its verified (screenshot-backed) seconds, any other shift is wall-clock time minus pauses (an open shift counts up to now).';
const clockRangeErrors = {
  400: 'from or to missing, not a valid YYYY-MM-DD date, or from is after to',
};

createApiDoc({
  method: 'get',
  path: '/api/clock/stats',
  tags: ['Clock'],
  summary: 'Total, active, break and overtime over a date range',
  description: `Sums clocked time over every shift whose clock_date falls in [from, to], rounded to whole minutes. ${clockRangeScope}`,
  query: clockScopedRangeQuerySchema,
  response: clockStatsResponseSchema,
  successDescription: 'Time totals',
  auth: true,
  errors: clockRangeErrors,
});

createApiDoc({
  method: 'get',
  path: '/api/clock/chart',
  tags: ['Clock'],
  summary: 'Active and break time per day over a date range',
  description: `One entry per clock_date that has at least one shift, sorted ascending; days with no shifts are omitted. Split shifts on the same day (and, for admin/lead, every employee's shifts) are summed into that day. ${clockRangeScope}`,
  query: clockScopedRangeQuerySchema,
  response: clockChartResponseSchema,
  successDescription: 'Per-day time',
  auth: true,
  errors: clockRangeErrors,
});
