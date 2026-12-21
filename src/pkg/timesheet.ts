// Monthly Timesheet: why an employee has no punch on a day.
// Uses the same rules as the Attendance Summary (src/pkg/attendance.ts), so the
// two reports never disagree:
//  - a day with a clock-in is never given a status (the punch is shown instead);
//  - days before the employee's start date don't count;
//  - weekly days off and public holidays aren't working days — checked before leave;
//  - an approved leave day (half day included) is leave, not absence;
//  - absent = a working day that is over (before today, Nepal time) with no clock-in
//    and no leave. Today and future days are never absent.
import { eachDate, isWorkingDay } from './attendance';

export type DayStatusKind = 'not_joined' | 'holiday' | 'weekly_off' | 'leave' | 'absent';

export interface DayStatus {
  kind: DayStatusKind;
  /** What the timesheet shows, e.g. "Leave (Sick Leave)", "Holiday (Dashain)". */
  label: string;
  /** Leave only: a half-day leave (counts as 0.5 day where days are counted). */
  halfDay?: boolean;
}

export interface DayStatusInput {
  date: string;
  /** Nepal date today, YYYY-MM-DD. */
  today: string;
  hasPunch: boolean;
  employeeStartDate: string | null;
  /** Holiday date → name. */
  holidays: Map<string, string>;
  weeklyOffDays: ReadonlySet<number>;
  /** This employee's approved leave overlapping the period. */
  leaves: Array<{ startDate: string; endDate: string; halfDay: boolean; typeName: string }>;
  /**
   * First day attendance was tracked in the app (the first clock-in anyone made).
   * Earlier days have no clock-in data, so they are never absent. Omit to count all days.
   */
  absenceFrom?: string | null;
}

/** Status for one employee on one day, or null when there is nothing to say (punch, or not over yet). */
export function dayStatus(input: DayStatusInput): DayStatus | null {
  const { date, today, hasPunch, employeeStartDate, holidays, weeklyOffDays, leaves, absenceFrom } = input;
  if (hasPunch) return null;
  if (employeeStartDate && date < employeeStartDate) return { kind: 'not_joined', label: 'Not joined' };

  const holiday = holidays.get(date);
  if (holiday !== undefined) return { kind: 'holiday', label: `Holiday (${holiday})` };
  if (!isWorkingDay(date, new Set(), weeklyOffDays)) return { kind: 'weekly_off', label: 'Weekly off' };

  const leave = leaves.find(l => l.startDate <= date && l.endDate >= date);
  if (leave) {
    return { kind: 'leave', label: `${leave.halfDay ? 'Half-day leave' : 'Leave'} (${leave.typeName})`, halfDay: leave.halfDay };
  }

  // The day isn't over yet (or hasn't come): no punch is not an absence.
  if (date >= today) return null;
  // Before clock-in tracking started there's no data to call anyone absent.
  if (absenceFrom !== undefined && (absenceFrom === null || date < absenceFrom)) return null;
  return { kind: 'absent', label: 'Absent' };
}

export type InternshipStatus = 'active' | 'completed' | 'converted' | 'terminated';

/**
 * The internship status the report shows. HR's Completed / Converted always
 * stands; otherwise an employee terminated in the app is Terminated; otherwise
 * HR's value, or — when none is set — Converted for someone no longer an
 * intern, else Active.
 */
export function effectiveInternshipStatus(e: {
  internshipStatus: InternshipStatus | null;
  status: string;
  role: string;
}): InternshipStatus {
  if (e.internshipStatus === 'completed' || e.internshipStatus === 'converted') return e.internshipStatus;
  if (e.status === 'terminated') return 'terminated';
  return e.internshipStatus ?? (e.role === 'intern' ? 'active' : 'converted');
}

/** Leave and absent days to take off an internship (half-day leave = 0.5). */
export interface InternDayCounts {
  calendarDays: number;
  leaveDays: number;
  absentDays: number;
  /** calendarDays − leaveDays − absentDays, never below 0. */
  daysCompleted: number;
}

/**
 * Intern Duration: calendar days from the joining date to `end` (both counted,
 * Saturdays and holidays included), minus leave days and absent days — the
 * same leave/absent days as the Monthly Timesheet (see dayStatus), except that
 * absences only count from `absenceFrom`, when clock-in tracking started.
 */
export function internDayCounts(input: {
  startDate: string;
  /** Last day to count: today, or the last working day of a finished internship. */
  end: string;
  today: string;
  punchDates: ReadonlySet<string>;
  holidays: Map<string, string>;
  weeklyOffDays: ReadonlySet<number>;
  leaves: DayStatusInput['leaves'];
  /** See DayStatusInput.absenceFrom; null = no clock-ins at all yet, so no absences. */
  absenceFrom: string | null;
}): InternDayCounts {
  const { startDate, end, today, punchDates, holidays, weeklyOffDays, leaves, absenceFrom } = input;
  let calendarDays = 0, leaveDays = 0, absentDays = 0;
  for (const date of startDate <= end ? eachDate(startDate, end) : []) {
    calendarDays++;
    const status = dayStatus({
      date, today, hasPunch: punchDates.has(date), employeeStartDate: startDate, holidays, weeklyOffDays, leaves, absenceFrom,
    });
    if (status?.kind === 'leave') leaveDays += status.halfDay ? 0.5 : 1;
    else if (status?.kind === 'absent') absentDays++;
  }
  return { calendarDays, leaveDays, absentDays, daysCompleted: Math.max(0, calendarDays - leaveDays - absentDays) };
}
