// How leave balances are earned and carried over (Settings → Leave Policy).
// Pure functions so the rules can be checked without a database.
//
// Company policy: sick leave is earned 1 day a month and unused days carry
// forward without limit; bereavement / maternity / paternity are given each
// time they're needed (per occasion), with no yearly balance.

import { nepalDateString } from './timezone';

export type Accrual = 'monthly' | 'yearly' | 'per_leave' | 'none';
export type CarryOver = 'all' | 'limit' | 'none';

export interface BalancePolicy {
  accrual: Accrual;
  /** Per month (monthly), per year (yearly) or per request (per_leave). */
  days: number;
  carryOver: CarryOver;
  carryOverLimit: number | null;
}

/** Types that keep a yearly balance row; per_leave and none don't. */
export function keepsBalance(accrual: Accrual): accrual is 'monthly' | 'yearly' {
  return accrual === 'monthly' || accrual === 'yearly';
}

export const round1 = (n: number) => Math.round(n * 10) / 10;

/** The balance year and month (1–12) it is now, in Nepal. */
export function currentLeaveMonth() {
  const [year, month] = nepalDateString().split('-').map(Number);
  return { year, month };
}

/**
 * Months of `year` someone earns leave in, up to and including `throughMonth`
 * (1–12). Someone who started mid-year earns from their start month; before
 * their start year, nothing. No start date counts as employed all year.
 */
export function monthsEarned(year: number, throughMonth: number, startDate?: string | null): number {
  let first = 1;
  if (startDate) {
    const startYear = Number(startDate.slice(0, 4));
    if (startYear > year) return 0;
    if (startYear === year) first = Number(startDate.slice(5, 7));
  }
  return Math.max(0, throughMonth - first + 1);
}

/** Days a type gives over the whole of `year` (a mid-year joiner earns monthly types from their start month). */
export function yearAllotment(p: BalancePolicy, year: number, startDate?: string | null): number {
  if (p.accrual === 'monthly') return round1(p.days * monthsEarned(year, 12, startDate));
  if (p.accrual === 'yearly') return monthsEarned(year, 12, startDate) > 0 ? p.days : 0;
  return 0;
}

/** Days earned by the end of `month` (1–12) of `year`. Yearly types are all there from the start. */
export function earnedThrough(p: BalancePolicy, year: number, month: number, startDate?: string | null): number {
  if (p.accrual === 'monthly') return round1(p.days * monthsEarned(year, month, startDate));
  return yearAllotment(p, year, startDate);
}

/** Of what's left at the end of a year, how much moves to the next. */
export function carryInto(p: BalancePolicy, leftover: number): number {
  if (!keepsBalance(p.accrual) || leftover <= 0) return 0;
  if (p.carryOver === 'all') return round1(leftover);
  if (p.carryOver === 'limit') return round1(Math.min(leftover, p.carryOverLimit ?? 0));
  return 0;
}

export interface StoredBalance {
  /** Brought from last year. */
  carriedOver: number;
  /** Whole-year allotment. */
  total: number;
  /** Starting balances and manual corrections (can be negative). */
  adjusted: number;
  taken: number;
}

/** What's left once the whole year is earned: carried + allotment + adjustments − taken (what carries into next year). */
export function yearEndLeftover(b: StoredBalance): number {
  return round1(b.carriedOver + b.total + b.adjusted - b.taken);
}

/**
 * What's available so far in `month` of the balance's year: carried + adjustments + the year's
 * days, minus those still to be earned (before taken). It starts from the stored `total`, not
 * the type's rule, because older imports set someone's starting balance there.
 */
export function availableSoFar(p: BalancePolicy, b: Omit<StoredBalance, 'taken'>, year: number, month: number, startDate?: string | null): number {
  const stillToEarn = yearAllotment(p, year, startDate) - earnedThrough(p, year, month, startDate);
  return round1(b.carriedOver + b.adjusted + b.total - stillToEarn);
}

/** What someone can still use in `month` of the balance's year: available so far − taken. */
export function availableIn(p: BalancePolicy, b: StoredBalance, year: number, month: number, startDate?: string | null): number {
  return round1(availableSoFar(p, b, year, month, startDate) - b.taken);
}

/** Days of a leave that aren't covered and so are unpaid. */
export function unpaidDays(p: BalancePolicy & { paid: boolean }, days: number, available: number): number {
  if (!p.paid) return days;
  if (p.accrual === 'none') return 0;
  if (p.accrual === 'per_leave') return round1(Math.max(0, days - p.days));
  return round1(Math.max(0, days - Math.max(available, 0)));
}

export interface LeaveSpan {
  startDate: string;
  endDate: string;
  halfDay: boolean;
}

/** How many days a leave is; a half day is 0.5. */
export function leaveDays(l: LeaveSpan): number {
  return l.halfDay ? 0.5 : Math.round((Date.parse(l.endDate.slice(0, 10)) - Date.parse(l.startDate.slice(0, 10))) / 86_400_000) + 1;
}

/** Leave days in each month of `year` (index 0 = January); a leave over a month end is split by date, a half day counts 0.5. */
export function daysByMonth(leaves: readonly LeaveSpan[], year: number): number[] {
  const months = Array<number>(12).fill(0);
  for (const l of leaves) {
    if (l.halfDay) {
      if (Number(l.startDate.slice(0, 4)) === year) months[Number(l.startDate.slice(5, 7)) - 1] += 0.5;
      continue;
    }
    const from = new Date(`${l.startDate.slice(0, 10)}T00:00:00Z`);
    const to = new Date(`${l.endDate.slice(0, 10)}T00:00:00Z`);
    for (const d = from; d <= to; d.setUTCDate(d.getUTCDate() + 1)) {
      if (d.getUTCFullYear() === year) months[d.getUTCMonth()] += 1;
    }
  }
  return months.map(round1);
}

/**
 * Paid and unpaid leave days in each month of `year`. A leave's unpaid days are
 * its last ones (the days beyond what was available), so a leave over a month
 * end puts its unpaid part in the later month.
 */
export function paidUnpaidByMonth(leaves: readonly (LeaveSpan & { unpaidDays: number })[], year: number) {
  const paid = Array<number>(12).fill(0);
  const unpaid = Array<number>(12).fill(0);
  for (const l of leaves) {
    // Each day off, in order, with its weight (a half day is 0.5).
    const days: { iso: string; weight: number }[] = [];
    if (l.halfDay) days.push({ iso: l.startDate.slice(0, 10), weight: 0.5 });
    else {
      const to = new Date(`${l.endDate.slice(0, 10)}T00:00:00Z`);
      for (const d = new Date(`${l.startDate.slice(0, 10)}T00:00:00Z`); d <= to; d.setUTCDate(d.getUTCDate() + 1)) {
        days.push({ iso: d.toISOString().slice(0, 10), weight: 1 });
      }
    }
    let unpaidLeft = Number(l.unpaidDays) || 0;
    for (let i = days.length - 1; i >= 0; i--) {
      const { iso, weight } = days[i];
      const u = Math.min(weight, Math.max(unpaidLeft, 0));
      unpaidLeft -= u;
      if (Number(iso.slice(0, 4)) !== year) continue;
      const m = Number(iso.slice(5, 7)) - 1;
      unpaid[m] += u;
      paid[m] += weight - u;
    }
  }
  return { paid: paid.map(round1), unpaid: unpaid.map(round1) };
}

/** Days earned in each month of `year` (monthly types; a yearly type's days all arrive in January). */
export function earnedByMonth(p: BalancePolicy, year: number, startDate?: string | null): number[] {
  return Array.from({ length: 12 }, (_, i) =>
    round1(earnedThrough(p, year, i + 1, startDate) - (i === 0 ? 0 : earnedThrough(p, year, i, startDate))),
  );
}
