// Date-range query params shared by the reports that take a from–to period.
import AppError from './AppError';

/** Longest range a report accepts — keeps per-day calculations (attendance) cheap. */
export const MAX_RANGE_DAYS = 731;

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** True for a real calendar date in 'YYYY-MM-DD' form (rejects e.g. 2026-02-30). */
export function isIsoDate(value: string): boolean {
  if (!ISO_DATE.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}

/** First and last day of an AD month. */
export function monthBounds(year: number, month: number): { from: string; to: string } {
  const mm = String(month).padStart(2, '0');
  return { from: `${year}-${mm}-01`, to: new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10) };
}

/**
 * The period a report covers: `from`/`to` when both are given, otherwise the
 * fallback (usually a month). Throws a 400 for half a range, an inverted
 * range or one longer than MAX_RANGE_DAYS.
 */
export function resolveDateRange(
  query: { from?: string; to?: string },
  fallback: () => { from: string; to: string },
): { from: string; to: string } {
  if (!query.from && !query.to) return fallback();
  if (!query.from || !query.to) throw new AppError('Give both "from" and "to", or neither.', 400);
  if (query.from > query.to) throw new AppError('"from" must be on or before "to".', 400);
  if (daysBetween(query.from, query.to) + 1 > MAX_RANGE_DAYS) {
    throw new AppError(`The date range can be at most ${MAX_RANGE_DAYS} days.`, 400);
  }
  return { from: query.from, to: query.to };
}
