// Headcount over time, rebuilt from start dates and exit dates (there is no
// stored history). Dates are 'YYYY-MM-DD' strings, so plain string
// comparison orders them correctly.

export interface RosterEntry {
  status: string;
  startDate: string | null;
  /** last_working_day of a completed offboarding; null if none. */
  exitDate: string | null;
}

export interface HeadcountPoint {
  /** 'YYYY-MM' */
  month: string;
  /** People on the roster at the end of the month (or on `asOf` for the current month). */
  headcount: number;
  hires: number;
  exits: number;
}

export interface HeadcountGaps {
  /** Counted in every month, since we can't tell when they joined. */
  missingStartDate: number;
  /** Terminated with no recorded exit date — left out of the history entirely. */
  missingExitDate: number;
}

function lastDayOfMonth(year: number, month: number): string {
  const d = new Date(Date.UTC(year, month, 0)); // month is 1-based → day 0 of next month
  return d.toISOString().slice(0, 10);
}

/** The `months` months ending with the month of `asOf`, oldest first, as [year, month]. */
export function monthRange(asOf: string, months: number): Array<[number, number]> {
  let year = Number(asOf.slice(0, 4));
  let month = Number(asOf.slice(5, 7));
  const out: Array<[number, number]> = [];
  for (let i = 0; i < months; i++) {
    out.unshift([year, month]);
    month -= 1;
    if (month === 0) { month = 12; year -= 1; }
  }
  return out;
}

export function buildHeadcountTrend(roster: RosterEntry[], asOf: string, months: number) {
  const gaps: HeadcountGaps = { missingStartDate: 0, missingExitDate: 0 };
  const people: Array<{ start: string | null; exit: string | null }> = [];

  for (const e of roster) {
    if (e.status === 'onboarding') continue; // hasn't joined yet
    const exited = e.status === 'terminated';
    if (exited && !e.exitDate) { gaps.missingExitDate++; continue; }
    if (!e.startDate) gaps.missingStartDate++;
    people.push({ start: e.startDate, exit: exited ? e.exitDate : null });
  }

  const trend: HeadcountPoint[] = monthRange(asOf, months).map(([year, month]) => {
    const key = `${year}-${String(month).padStart(2, '0')}`;
    const monthEnd = lastDayOfMonth(year, month);
    const cutoff = monthEnd < asOf ? monthEnd : asOf;
    let headcount = 0, hires = 0, exits = 0;
    for (const p of people) {
      // The last working day still counts as on the roster.
      if ((!p.start || p.start <= cutoff) && (!p.exit || p.exit >= cutoff)) headcount++;
      if (p.start && p.start.startsWith(key) && p.start <= asOf) hires++;
      if (p.exit && p.exit.startsWith(key) && p.exit <= asOf) exits++;
    }
    return { month: key, headcount, hires, exits };
  });

  return { trend, gaps };
}

/** 'YYYY-MM' keys of every month touching [from, to], oldest first. */
export function monthKeysBetween(from: string, to: string): string[] {
  let year = Number(from.slice(0, 4));
  let month = Number(from.slice(5, 7));
  const last = to.slice(0, 7);
  const out: string[] = [];
  for (;;) {
    const key = `${year}-${String(month).padStart(2, '0')}`;
    if (key > last) break;
    out.push(key);
    month += 1;
    if (month === 13) { month = 1; year += 1; }
  }
  return out;
}

/**
 * Hires and exits per month over [from, to], from the same dated lists the
 * report shows — so the chart and the lists always agree. Months with no
 * movement are kept as zeros.
 */
export function monthlyMovement(
  from: string,
  to: string,
  hireDates: string[],
  exitDates: string[],
): Array<{ month: string; hires: number; exits: number; net: number }> {
  const counts = new Map(monthKeysBetween(from, to).map(k => [k, { hires: 0, exits: 0 }]));
  for (const d of hireDates) counts.get(d.slice(0, 7))!.hires++;
  for (const d of exitDates) counts.get(d.slice(0, 7))!.exits++;
  return [...counts].map(([month, c]) => ({ month, ...c, net: c.hires - c.exits }));
}
