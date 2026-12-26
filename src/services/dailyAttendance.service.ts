import * as clockRepo from '../repositories/clock.repository';
import * as dailyAttendanceRepo from '../repositories/dailyAttendance.repository';
import * as workPolicyRepo from '../repositories/workPolicy.repository';
import type { DailyAttendanceQuery, DailyAttendanceStatus } from '../dtos/clock.dto';
import { DEFAULT_WEEKLY_OFF_DAYS, eachDate } from '../pkg/attendance';
import { sumOvertime } from '../pkg/overtime';
import { dayStatus } from '../pkg/timesheet';
import { nepalDateString } from '../pkg/timezone';
import AppError from '../pkg/AppError';
import { buildLateChecker, getShiftActiveBreak, parseRange, toMinutes } from './clock.service';

const MAX_DAYS = 366;

type AttendanceEmployee = Awaited<ReturnType<typeof clockRepo.findAttendanceEmployees>>[number];

interface DailyAttendanceRow {
  employee_id: number;
  employee_code: string | null;
  name: string;
  department: string | null;
  date: string;
  clock_in: Date | null;
  clock_out: Date | null;
  break_count: number;
  break_minutes: number;
  active_minutes: number;
  overtime_minutes: number;
  total_minutes: number;
  is_late: boolean;
  status: DailyAttendanceStatus;
  note: string | null;
}

function groupBy<T>(items: T[], key: (item: T) => string): Map<string, T[]> {
  const map = new Map<string, T[]>();
  for (const item of items) {
    const k = key(item);
    if (!map.has(k)) map.set(k, []);
    map.get(k)!.push(item);
  }
  return map;
}

/** Everyone's attendance, one row per employee per day. */
export async function team(query: DailyAttendanceQuery) {
  return buildDays(await clockRepo.findAttendanceEmployees(query), query, true);
}

/** The caller's own attendance, one row per day. */
export async function mine(userId: number, query: DailyAttendanceQuery) {
  return buildDays(await clockRepo.findAttendanceEmployee(userId), query, false);
}

/**
 * Days worked, plus why the other days weren't. Hours are as in
 * GET /clock/stats, overtime is approved overtime requests (pkg/overtime), and
 * days without a clock-in are explained by pkg/timesheet.
 * Future days and days before someone joined are left out.
 */
async function buildDays(people: AttendanceEmployee[], query: DailyAttendanceQuery, isTeam: boolean) {
  const { from, to: requestedTo } = parseRange(query);
  const today = nepalDateString();
  const to = requestedTo < today ? requestedTo : today;
  const dates = from <= to ? eachDate(from, to) : [];
  if (dates.length > MAX_DAYS) throw new AppError(`The date range can be at most ${MAX_DAYS} days.`, 400);

  const ids = people.map((p) => p.id);
  const [shifts, overtime, holidayRows, leaveRows, workPolicy, absenceFrom, isLate] = await Promise.all([
    getShiftActiveBreak(from, to, ids),
    dailyAttendanceRepo.findOvertimeRequests(from, to, ids),
    dailyAttendanceRepo.findHolidays(from, to),
    dailyAttendanceRepo.findApprovedLeavesInRange(from, to, ids),
    workPolicyRepo.get(),
    dailyAttendanceRepo.findFirstClockDate(),
    buildLateChecker(),
  ]);

  const shiftsByDay = groupBy(shifts, (s) => `${s.employeeId}|${s.date}`);
  const overtimeByDay = groupBy(overtime, (o) => `${o.employeeId}|${o.workDate}`);
  const leavesByEmployee = groupBy(
    leaveRows.map((l) => ({
      employeeId: l.employeeId, startDate: l.startDate, endDate: l.endDate,
      halfDay: Boolean(l.halfDay), typeName: l.leaveTypeName ?? l.leaveType,
    })),
    (l) => String(l.employeeId),
  );
  const holidays = new Map(holidayRows.map((h) => [h.date, h.name]));
  const weeklyOffDays = new Set(workPolicy?.weeklyOffDays ?? DEFAULT_WEEKLY_OFF_DAYS);

  const rows = people.flatMap((person) => dates.flatMap((date): DailyAttendanceRow[] => {
    const key = `${person.id}|${date}`;
    const dayShifts = shiftsByDay.get(key) ?? [];
    const employee = {
      employee_id: person.id,
      employee_code: person.code,
      name: person.name,
      department: person.department,
      date,
    };
    const overtimeHours = sumOvertime(overtimeByDay.get(key) ?? []).get(person.id)?.hours ?? 0;

    if (!dayShifts.length) {
      // Admins don't have to clock in: they are never absent, and the team list skips their empty days.
      const isAdmin = person.role === 'admin';
      if (isAdmin && isTeam) return [];
      const reason = dayStatus({
        date, today, hasPunch: false, employeeStartDate: person.startDate, holidays, weeklyOffDays,
        leaves: leavesByEmployee.get(String(person.id)) ?? [], absenceFrom,
      });
      if (reason?.kind === 'not_joined') return [];
      const absent = reason?.kind === 'absent';
      const status: DailyAttendanceStatus =
        reason?.kind === 'leave' ? 'on_leave' : absent && !isAdmin ? 'absent' : 'inactive';
      return [{
        ...employee, clock_in: null, clock_out: null, break_count: 0, break_minutes: 0, active_minutes: 0,
        overtime_minutes: Math.round(overtimeHours * 60), total_minutes: 0, is_late: false, status,
        note: absent && isAdmin ? null : reason?.label ?? null,
      }];
    }

    // A day can hold several shifts (clock out, then in again).
    const clockIn = dayShifts.reduce((first, s) => (s.clockIn < first ? s.clockIn : first), dayShifts[0].clockIn);
    const stillIn = dayShifts.some((s) => !s.clockOut);
    const clockOut = stillIn ? null : new Date(Math.max(...dayShifts.map((s) => s.clockOut!.getTime())));
    const active_minutes = toMinutes(dayShifts.reduce((sum, s) => sum + s.activeSeconds, 0));
    const break_minutes = toMinutes(dayShifts.reduce((sum, s) => sum + s.breakSeconds, 0));
    return [{
      ...employee,
      clock_in: clockIn,
      clock_out: clockOut,
      break_count: dayShifts.reduce((sum, s) => sum + s.breakCount, 0),
      break_minutes,
      active_minutes,
      overtime_minutes: Math.round(overtimeHours * 60),
      total_minutes: active_minutes + break_minutes,
      is_late: isLate(clockIn, date),
      status: 'active',
      note: null,
    }];
  }));

  const direction = query.sortDir === 'asc' ? 1 : -1;
  const matching = rows
    .filter((r) => !query.status || r.status === query.status)
    .sort((a, b) => direction * a.date.localeCompare(b.date) || a.name.localeCompare(b.name) || a.employee_id - b.employee_id);

  const { page, limit } = query;
  return {
    data: matching.slice((page - 1) * limit, page * limit),
    pagination: { page, limit, total: matching.length, totalPages: Math.max(1, Math.ceil(matching.length / limit)) },
  };
}
