// Attendance % for a date range. Rules (agreed for the Reports hub):
//  - Working days are Sunday–Friday (Saturday is the weekly day off),
//    minus public holidays.
//  - An approved leave day is taken out of the working days, so leave never
//    lowers someone's %. If they clocked in anyway, it counts as present.
//  - Days before the employee's start date don't count.
//  - Present = at least one clock-in that day; late = the day's first clock-in was late.
// Dates are 'YYYY-MM-DD' strings throughout.

export const SATURDAY = 6;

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

export function isWorkingDay(date: string, holidays: Set<string>): boolean {
  return new Date(`${date}T00:00:00Z`).getUTCDay() !== SATURDAY && !holidays.has(date);
}

export function computeAttendance(input: AttendanceInput): AttendanceResult {
  const { from, to, holidays, employee, clockIns, leaves, isLate } = input;
  const start = employee.startDate && employee.startDate > from ? employee.startDate : from;
  const onLeave = (date: string) => leaves.some(l => l.startDate <= date && l.endDate >= date);

  let working = 0, present = 0, late = 0, leave = 0;
  for (const date of start <= to ? eachDate(start, to) : []) {
    if (!isWorkingDay(date, holidays)) continue;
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
