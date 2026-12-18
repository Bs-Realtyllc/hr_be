import '../openapi/zod-extend';
import { z } from 'zod';
import { bindAndValidate, optionalNullable } from '../pkg/validation';

/** Longest range one request may add (a festival is at most a couple of weeks). */
export const MAX_HOLIDAY_RANGE_DAYS = 31;

const isoDate = (field: string) => z.string().regex(/^\d{4}-\d{2}-\d{2}$/, `${field} must be in YYYY-MM-DD format`);

export const createBodySchema = z
  .object({
    name: z.string().trim().min(1, 'name is required'),
    holiday_date: isoDate('holiday_date'),
    end_date: optionalNullable(isoDate('end_date')).openapi({
      description: `Optional last day, inclusive. Adds one holiday per day from holiday_date to end_date (at most ${MAX_HOLIDAY_RANGE_DAYS} days), each with the same name and message.`,
      example: '2026-10-06',
    }),
    year: optionalNullable(z.coerce.number().int()).openapi({ description: 'Defaults to the year of holiday_date if omitted. Ignored for a range: each day uses its own year.' }),
    message: optionalNullable(z.string()),
  })
  .refine((b) => !b.end_date || b.end_date >= b.holiday_date, {
    message: 'End date cannot be before the start date',
    path: ['end_date'],
  })
  .refine((b) => !b.end_date || daysInclusive(b.holiday_date, b.end_date) <= MAX_HOLIDAY_RANGE_DAYS, {
    message: `A holiday range can be at most ${MAX_HOLIDAY_RANGE_DAYS} days`,
    path: ['end_date'],
  })
  .openapi('HolidayCreateRequest');

function daysInclusive(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000) + 1;
}

/** Most rows one bulk request may carry. */
export const MAX_BULK_HOLIDAYS = 100;

const bulkItemSchema = z
  .object({
    name: z.string().trim().min(1, 'name is required'),
    holiday_date: isoDate('holiday_date'),
    end_date: optionalNullable(isoDate('end_date')),
    message: optionalNullable(z.string()),
  })
  .refine((b) => !b.end_date || b.end_date >= b.holiday_date, { message: 'End date cannot be before the start date', path: ['end_date'] })
  .refine((b) => !b.end_date || daysInclusive(b.holiday_date, b.end_date) <= MAX_HOLIDAY_RANGE_DAYS, {
    message: `A holiday range can be at most ${MAX_HOLIDAY_RANGE_DAYS} days`,
    path: ['end_date'],
  });

export const bulkCreateBodySchema = z
  .object({
    holidays: z
      .array(bulkItemSchema)
      .min(1, 'Add at least one holiday')
      .max(MAX_BULK_HOLIDAYS, `At most ${MAX_BULK_HOLIDAYS} holidays at a time`)
      .openapi({ description: 'Each item is one holiday, or one per day from holiday_date to end_date.' }),
  })
  .openapi('HolidayBulkCreateRequest');

export type HolidayBulkCreateInput = Omit<HolidayCreateInput, 'year'>[];

export function toBulkCreateInput(body: unknown): HolidayBulkCreateInput {
  const b = body as Record<string, unknown>;
  const parsed = bindAndValidate(bulkCreateBodySchema, { holidays: b?.holidays });
  return parsed.holidays.map((h) => ({
    name: h.name,
    holiday_date: h.holiday_date,
    end_date: h.end_date && h.end_date !== h.holiday_date ? h.end_date : null,
    message: h.message?.trim() || null,
  }));
}

export const holidayResponseSchema = z
  .object({
    id: z.number().int(),
    name: z.string(),
    message: z.string().nullable(),
    holiday_date: z.string(),
    year: z.number().int(),
    created_at: z.string().datetime(),
  })
  .openapi('Holiday');

export interface HolidayCreateInput {
  name: string;
  holiday_date: string;
  /** Last day of a range, inclusive; null for a single day. */
  end_date: string | null;
  year: number;
  message: string | null;
}

export interface HolidayResponse {
  id: number;
  name: string;
  message: string | null;
  holiday_date: string;
  year: number;
  created_at: Date;
}

export function toCreateInput(body: unknown): HolidayCreateInput {
  const b = body as Record<string, any>;
  const parsed = bindAndValidate(createBodySchema, {
    ...b,
    year: b?.year || (b?.holiday_date ? new Date(b.holiday_date).getFullYear() : undefined),
  });
  return {
    name: parsed.name,
    holiday_date: parsed.holiday_date,
    end_date: parsed.end_date && parsed.end_date !== parsed.holiday_date ? parsed.end_date : null,
    year: parsed.year as number,
    message: parsed.message || null,
  };
}

export function toResponse(holiday: Record<string, any> | null): HolidayResponse | null {
  if (!holiday) return null;
  return {
    id: holiday.id,
    name: holiday.name,
    message: holiday.message,
    holiday_date: holiday.holiday_date,
    year: holiday.year,
    created_at: holiday.created_at,
  };
}

export function toResponseList(rows: Record<string, any>[]): HolidayResponse[] {
  return rows.map((r) => toResponse(r) as HolidayResponse);
}
