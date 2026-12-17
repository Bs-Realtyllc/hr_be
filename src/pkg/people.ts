// Pure helpers for the People reports (tenure bands, salary histogram).
// Dates are 'YYYY-MM-DD' strings.

export const TENURE_BANDS = [
  { key: 'lt1', label: 'Less than 1 year', minYears: 0, maxYears: 1 },
  { key: '1to2', label: '1–2 years', minYears: 1, maxYears: 2 },
  { key: '2to5', label: '2–5 years', minYears: 2, maxYears: 5 },
  { key: '5plus', label: '5+ years', minYears: 5, maxYears: Infinity },
] as const;

export type TenureBandKey = (typeof TENURE_BANDS)[number]['key'] | 'unknown';

/** Whole years plus fraction between two dates (calendar-accurate on whole years). */
export function yearsBetween(from: string, to: string): number {
  const [fy, fm, fd] = from.split('-').map(Number);
  const [ty, tm, td] = to.split('-').map(Number);
  let years = ty - fy;
  if (tm < fm || (tm === fm && td < fd)) years -= 1;
  // Fraction of the current year, for display ("2.4 yrs").
  const anniversary = Date.UTC(fy + years, fm - 1, fd);
  const next = Date.UTC(fy + years + 1, fm - 1, fd);
  const frac = (Date.UTC(ty, tm - 1, td) - anniversary) / (next - anniversary);
  return Math.max(0, years + frac);
}

export function tenureBand(startDate: string | null, asOf: string): TenureBandKey {
  if (!startDate || startDate > asOf) return 'unknown';
  const years = yearsBetween(startDate, asOf);
  return TENURE_BANDS.find(b => years >= b.minYears && years < b.maxYears)!.key;
}

/**
 * A round bin width giving roughly `target` bins over the range (1, 2, 2.5, 5 × 10^n),
 * never narrower than `minWidth` — so one salary, or many equal ones, still gets a sensible band.
 */
export function niceBinWidth(min: number, max: number, target = 8, minWidth = 1000): number {
  const raw = Math.max(max - min, minWidth) / target;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].find(s => s * pow >= raw)!;
  return Math.max(step * pow, minWidth);
}

export interface SalaryBin { from: number; to: number; count: number }

/** Histogram over [floor(min), ceil(max)] with round bin edges. `to` is exclusive except for the last bin. */
export function salaryHistogram(values: number[], target = 8): SalaryBin[] {
  if (!values.length) return [];
  const min = Math.min(...values);
  const max = Math.max(...values);
  const width = niceBinWidth(min, max, target);
  const start = Math.floor(min / width) * width;
  const binCount = Math.max(1, Math.floor((max - start) / width) + 1);
  const bins: SalaryBin[] = Array.from({ length: binCount }, (_, i) => ({
    from: start + i * width,
    to: start + (i + 1) * width,
    count: 0,
  }));
  for (const v of values) bins[Math.min(binCount - 1, Math.floor((v - start) / width))].count++;
  return bins;
}

export function median(values: number[]): number | null {
  if (!values.length) return null;
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}
