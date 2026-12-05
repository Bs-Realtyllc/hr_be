import * as holidayRepo from '../repositories/holiday.repository';
import type { HolidayCreateInput } from '../dtos/holiday.dto';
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

export async function remove(id: string) {
  await holidayRepo.remove(id);
}
