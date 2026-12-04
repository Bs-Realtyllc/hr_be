// Nepali (Bikram Sambat) calendar helpers. Payroll runs on English (AD)
// months, but IRD deadlines follow Nepali months, so this bridges the two.
// Conversion tables come from nepali-date-converter (BS 2000–2090).
import NepaliDate from 'nepali-date-converter';

/**
 * Day of the following Nepali month by which the month's TDS must be
 * deposited / eTDS filed. 15 per the Reports developer guide — confirm
 * against the current IRD rule before relying on it.
 */
export const ETDS_DUE_DAY = 15;

export interface BsDate {
  year: number;
  /** 1–12 (Baisakh = 1). */
  month: number;
  day: number;
  monthName: string;
  /** e.g. '15 Magh 2083' */
  label: string;
}

function parseAd(date: string): Date {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(y, m - 1, d);
}

function formatAd(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function toBsDate(nd: NepaliDate): BsDate {
  const monthName = nd.format('MMMM', 'en');
  return {
    year: nd.getYear(),
    month: nd.getMonth() + 1,
    day: nd.getDate(),
    monthName,
    label: `${nd.getDate()} ${monthName} ${nd.getYear()}`,
  };
}

/** AD 'YYYY-MM-DD' → Nepali date. */
export function adToBs(date: string): BsDate {
  return toBsDate(new NepaliDate(parseAd(date)));
}

/** Nepali date (month 1–12) → AD 'YYYY-MM-DD'. */
export function bsToAd(year: number, month: number, day: number): string {
  return formatAd(new NepaliDate(year, month - 1, day).toJsDate());
}

/**
 * eTDS due date for an AD payroll month. Salary — and so the TDS on it — is
 * paid on the last day of the AD month; the deposit is due on ETDS_DUE_DAY of
 * the Nepali month after the one that pay day falls in.
 */
export function etdsDueDate(year: number, month: number): { payDate: string; payDateBs: BsDate; dueDate: string; dueDateBs: BsDate } {
  const payDate = formatAd(new Date(year, month, 0));
  const payDateBs = adToBs(payDate);
  const nextYear = payDateBs.month === 12 ? payDateBs.year + 1 : payDateBs.year;
  const nextMonth = payDateBs.month === 12 ? 1 : payDateBs.month + 1;
  const dueDate = bsToAd(nextYear, nextMonth, ETDS_DUE_DAY);
  return { payDate, payDateBs, dueDate, dueDateBs: adToBs(dueDate) };
}
