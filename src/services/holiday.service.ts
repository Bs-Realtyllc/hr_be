import * as holidayRepo from '../repositories/holiday.repository';
import type { HolidayBulkCreateInput, HolidayCreateInput } from '../dtos/holiday.dto';
import { eachDate } from '../pkg/attendance';
import AppError from '../pkg/AppError';

export async function list(year?: string) {
  return year ? holidayRepo.findByYear(year) : holidayRepo.findAll();
}

/** Adds one holiday, or one per day for a range. All days are added or none. */
export async function create(data: HolidayCreateInput, actorId: number | null): Promise<number[]> {
  if (!data.end_date) return [await holidayRepo.create(data, actorId)];

  const dates = eachDate(data.holiday_date, data.end_date);
  // Say which day clashes instead of the generic duplicate error.
  const [clash] = await holidayRepo.findByDates(dates);
  if (clash) {
    throw new AppError(`${clash.holiday_date} is already a holiday (${clash.name}). Nothing was added.`, 409);
  }

  return holidayRepo.createMany(
    dates.map((date) => ({ name: data.name, holiday_date: date, year: Number(date.slice(0, 4)), message: data.message })),
    actorId,
  );
}

/**
 * Adds every row (ranges expanded to one holiday per day) or nothing.
 * Fails with the first day that is already a holiday or appears in two rows.
 */
export async function createBulk(rows: HolidayBulkCreateInput, actorId: number | null): Promise<number[]> {
  const days: { name: string; holiday_date: string; year: number; message: string | null }[] = [];
  const nameByDate = new Map<string, string>();
  for (const r of rows) {
    for (const date of r.end_date ? eachDate(r.holiday_date, r.end_date) : [r.holiday_date]) {
      const other = nameByDate.get(date);
      if (other !== undefined) {
        throw new AppError(`${date} is in two rows (${other} and ${r.name}). Nothing was added.`, 409);
      }
      nameByDate.set(date, r.name);
      days.push({ name: r.name, holiday_date: date, year: Number(date.slice(0, 4)), message: r.message });
    }
  }

  const [clash] = await holidayRepo.findByDates([...nameByDate.keys()]);
  if (clash) {
    throw new AppError(`${clash.holiday_date} is already a holiday (${clash.name}). Nothing was added.`, 409);
  }

  days.sort((a, b) => a.holiday_date.localeCompare(b.holiday_date));
  return holidayRepo.createMany(days, actorId);
}

export async function remove(id: string) {
  await holidayRepo.remove(id);
}
