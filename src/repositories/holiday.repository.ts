import { eq, asc, inArray } from 'drizzle-orm';
import { db } from '../config/database';
import { holidays } from '../../drizzle/schema';

const holidaysColumns = {
  id: holidays.id,
  name: holidays.name,
  message: holidays.message,
  holiday_date: holidays.holidayDate,
  year: holidays.year,
  created_at: holidays.createdAt,
  updated_at: holidays.updatedAt,
  created_by: holidays.createdBy,
  updated_by: holidays.updatedBy,
};

function insertedId(result: any): number {
  return result[0].insertId as number;
}

export async function findAll() {
  return db.select(holidaysColumns).from(holidays).orderBy(asc(holidays.holidayDate));
}

export async function findByYear(year: number | string) {
  return db.select(holidaysColumns).from(holidays).where(eq(holidays.year, Number(year))).orderBy(asc(holidays.holidayDate));
}

export async function create(
  { name, holiday_date, year, message }: any,
  actorId: number | null = null
) {
  const result = await db.insert(holidays).values({
    name,
    holidayDate: holiday_date,
    year,
    message: message || null,
    createdBy: actorId,
    updatedBy: actorId,
    createdAt: new Date(),
  } as any);
  return insertedId(result);
}

/** Holidays already on any of `dates` (YYYY-MM-DD). */
export async function findByDates(dates: string[]) {
  if (!dates.length) return [];
  return db
    .select({ name: holidays.name, holiday_date: holidays.holidayDate })
    .from(holidays)
    .where(inArray(holidays.holidayDate, dates))
    .orderBy(asc(holidays.holidayDate));
}

/** Inserts every row or none (holiday_date is unique, so a clash rolls the whole batch back). */
export async function createMany(
  rows: { name: string; holiday_date: string; year: number; message: string | null }[],
  actorId: number | null = null,
) {
  return db.transaction(async (tx) => {
    const ids: number[] = [];
    for (const r of rows) {
      const result = await tx.insert(holidays).values({
        name: r.name,
        holidayDate: r.holiday_date,
        year: r.year,
        message: r.message,
        createdBy: actorId,
        updatedBy: actorId,
        createdAt: new Date(),
      } as any);
      ids.push(insertedId(result));
    }
    return ids;
  });
}

export async function remove(id: number | string) {
  await db.delete(holidays).where(eq(holidays.id, Number(id)));
}
