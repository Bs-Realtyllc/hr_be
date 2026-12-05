// Daily Punches report: rolls clock shifts up to one row per employee per day.
// Pure — the service loads shifts, pauses and verified desktop time, then calls this.

export interface PunchShift {
  clockId: number;
  employeeId: number;
  clockDate: string;
  clockIn: Date;
  clockOut: Date | null;
  clockOutEstimated: boolean;
  source: 'web' | 'desktop';
}

export interface PunchPause {
  clockId: number;
  pause: Date;
  resume: Date | null;
}

export interface PunchDay {
  employeeId: number;
  date: string;
  firstIn: string;
  /** Last clock-out of the day; null while a shift is still open. */
  lastOut: string | null;
  shifts: number;
  breakMinutes: number;
  workedMinutes: number;
  stillClockedIn: boolean;
  /** Some clock-out that day was guessed by the auto-close job, not reported. */
  clockOutEstimated: boolean;
  sources: Array<'web' | 'desktop'>;
}

const seconds = (from: Date, to: Date) => Math.max(0, Math.floor((to.getTime() - from.getTime()) / 1000));

/** Seconds paused during a shift; a pause never resumed runs to the clock-out (or now). */
export function pauseSeconds(pauses: PunchPause[], shiftEnd: Date): number {
  return pauses.reduce((sum, p) => sum + seconds(p.pause, p.resume ?? shiftEnd), 0);
}

/**
 * Worked seconds for one shift, matching the Attendance tab: a closed desktop
 * shift counts only its verified (screenshot-backed) time; anything else is
 * clocked time minus pauses.
 */
export function shiftWorkedSeconds(
  shift: PunchShift, pausedSeconds: number, verifiedSeconds: number | undefined, now: Date,
): number {
  if (shift.source === 'desktop' && shift.clockOut) return verifiedSeconds ?? 0;
  return Math.max(0, seconds(shift.clockIn, shift.clockOut ?? now) - pausedSeconds);
}

export function buildPunchDays(
  shifts: PunchShift[],
  pauses: PunchPause[],
  verifiedSecondsByClockId: Map<number, number>,
  now: Date,
): PunchDay[] {
  const pausesByClock = new Map<number, PunchPause[]>();
  for (const p of pauses) {
    const list = pausesByClock.get(p.clockId) ?? [];
    list.push(p);
    pausesByClock.set(p.clockId, list);
  }

  const days = new Map<string, { day: PunchDay; breakSec: number; workedSec: number; lastOut: Date | null }>();
  for (const s of shifts) {
    const key = `${s.employeeId}|${s.clockDate}`;
    const end = s.clockOut ?? now;
    const breakSec = pauseSeconds(pausesByClock.get(s.clockId) ?? [], end);
    const workedSec = shiftWorkedSeconds(s, breakSec, verifiedSecondsByClockId.get(s.clockId), now);

    let entry = days.get(key);
    if (!entry) {
      entry = {
        day: {
          employeeId: s.employeeId, date: s.clockDate, firstIn: s.clockIn.toISOString(), lastOut: null,
          shifts: 0, breakMinutes: 0, workedMinutes: 0, stillClockedIn: false, clockOutEstimated: false, sources: [],
        },
        breakSec: 0, workedSec: 0, lastOut: null,
      };
      days.set(key, entry);
    }
    const { day } = entry;
    day.shifts += 1;
    if (s.clockIn.toISOString() < day.firstIn) day.firstIn = s.clockIn.toISOString();
    if (s.clockOut) {
      if (!entry.lastOut || s.clockOut > entry.lastOut) entry.lastOut = s.clockOut;
    } else {
      day.stillClockedIn = true;
    }
    if (s.clockOutEstimated) day.clockOutEstimated = true;
    if (!day.sources.includes(s.source)) day.sources.push(s.source);
    entry.breakSec += breakSec;
    entry.workedSec += workedSec;
  }

  return [...days.values()].map(({ day, breakSec, workedSec, lastOut }) => ({
    ...day,
    lastOut: day.stillClockedIn ? null : lastOut?.toISOString() ?? null,
    breakMinutes: Math.round(breakSec / 60),
    workedMinutes: Math.round(workedSec / 60),
    sources: day.sources.sort(),
  }));
}
