// Attendance % for a date range. Rules (agreed for the Reports hub):
//  - Working days are every day except the company's weekly days off
//    (Settings → Work Week, Saturday by default), minus public holidays.
//  - An approved leave day is taken out of the working days, so leave never
//    lowers someone's %. If they clocked in anyway, it counts as present.
//  - Days before the employee's start date don't count.
//  - Present = at least one clock-in that day; late = the day's first clock-in was late.
// Dates are 'YYYY-MM-DD' strings throughout.

/** JS day numbers (0 = Sunday … 6 = Saturday) that are off when nothing is configured. */
export const DEFAULT_WEEKLY_OFF_DAYS: readonly number[] = [6];

/**
 * Stored "0,6" → [0, 6]; "" → [] (no weekly day off). Null/undefined → the default.
 * Anything that isn't a day number 0–6 is ignored.
 */
export function parseWeeklyOffDays(value: string | null | undefined): number[] {
  if (value === null || value === undefined) return [...DEFAULT_WEEKLY_OFF_DAYS];
  return [...new Set(value.split(',').filter((part) => part.trim() !== '').map(Number))]
    .filter((d) => Number.isInteger(d) && d >= 0 && d <= 6)
    .sort((a, b) => a - b);
}

export interface AttendanceInput {
  from: string;
  to: string;
  holidays: Set<string>;
  employee: { startDate: string | null };
  /** Nepal date → first clock-in of that day. */
  clockIns: Map<string, Date>;
  /** Approved leave ranges overlapping the period. */
  leaves: Array<{ startDate: string; endDate: string }>;
  isLate: (clockIn: Date, clockDate: string) => boolean;
  /** Weekly days off (0 = Sunday … 6 = Saturday). */
  weeklyOffDays: ReadonlySet<number>;
}

export interface AttendanceResult {
  workingDays: number;
  present: number;
  late: number;
  leave: number;
  absent: number;
  /** present / workingDays × 100, one decimal; null when there are no working days. */
  attendancePct: number | null;
}

/** Every date from `from` to `to`, inclusive. */
export function eachDate(from: string, to: string): string[] {
  const out: string[] = [];
  const d = new Date(`${from}T00:00:00Z`);
  const end = new Date(`${to}T00:00:00Z`);
  while (d <= end) {
    out.push(d.toISOString().slice(0, 10));
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return out;
}

export function isWorkingDay(date: string, holidays: Set<string>, weeklyOffDays: ReadonlySet<number>): boolean {
  return !weeklyOffDays.has(new Date(`${date}T00:00:00Z`).getUTCDay()) && !holidays.has(date);
}

export function computeAttendance(input: AttendanceInput): AttendanceResult {
  const { from, to, holidays, employee, clockIns, leaves, isLate, weeklyOffDays } = input;
  const start = employee.startDate && employee.startDate > from ? employee.startDate : from;
  const onLeave = (date: string) => leaves.some(l => l.startDate <= date && l.endDate >= date);

  let working = 0, present = 0, late = 0, leave = 0;
  for (const date of start <= to ? eachDate(start, to) : []) {
    if (!isWorkingDay(date, holidays, weeklyOffDays)) continue;
    const clockIn = clockIns.get(date);
    if (clockIn) {
      working++;
      present++;
      if (isLate(clockIn, date)) late++;
    } else if (onLeave(date)) {
      leave++;
    } else {
      working++;
    }
  }

  return {
    workingDays: working,
    present,
    late,
    leave,
    absent: working - present,
    attendancePct: working ? Math.round((present / working) * 1000) / 10 : null,
  };
}
