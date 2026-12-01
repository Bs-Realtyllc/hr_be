import '../openapi/zod-extend';
import { z } from 'zod';
import AppError from '../pkg/AppError';
import { bindAndValidate, optionalNullable } from '../pkg/validation';
import { fromDbUtc, instantField, timeZoneField } from '../pkg/instant';

// GET /google/meetings?from=&to= takes the same instant range as calendar events.
export { toRange, rangeQuerySchema, type CalendarEventRange as MeetingRange } from './calendarEvent.dto';

export const createBodySchema = z
  .object({
    title: z.string().trim().min(1, 'title, start_datetime, and end_datetime are required'),
    description: optionalNullable(z.string()),
    start_datetime: instantField('start_datetime').openapi({ example: '2026-11-28T10:00:00+05:45' } as any),
    end_datetime: instantField('end_datetime').openapi({ example: '2026-11-28T10:30:00+05:45' } as any),
    attendees: z.array(z.string().trim().email('attendees must be email addresses')),
    time_zone: timeZoneField().openapi({
      description:
        'IANA zone the times were entered in. Stored, and sets which zone Google shows the event in (attendees still see their own local time; Google falls back to APP_TIMEZONE).',
      example: 'America/New_York',
    }),
  })
  .refine((data) => data.end_datetime > data.start_datetime, {
    message: 'end_datetime must be after start_datetime',
    path: ['end_datetime'],
  })
  .openapi('MeetingInput');

export interface MeetingCreateInput {
  title: string;
  description: string | null;
  /** UTC "YYYY-MM-DD HH:mm:ss", parsed from ISO 8601 with a zone */
  start_datetime: string;
  end_datetime: string;
  attendees: string[];
  /**
   * IANA zone the times were entered in. Stored so the edit form reopens in
   * it, and tells Google which zone to show the event in (the times are exact
   * either way). Null → APP_TIMEZONE for Google.
   */
  time_zone: string | null;
  recurrence_type?: 'daily' | 'weekly' | 'monthly' | null;
  recurrence_end_date?: string | null;
}

export function toCreateInput(body: unknown): MeetingCreateInput {
  const b = body as Record<string, any>;
  if (!b?.title || !b?.start_datetime || !b?.end_datetime) {
    throw new AppError('title, start_datetime, and end_datetime are required', 400);
  }

  const parsed = bindAndValidate(createBodySchema, {
    title: b.title,
    description: b.description || null,
    start_datetime: b.start_datetime,
    end_datetime: b.end_datetime,
    attendees: b.attendees || [],
    time_zone: b.time_zone || null,
  });

  const validRecurrenceTypes = ['daily', 'weekly', 'monthly'];
  const recurrence_type = validRecurrenceTypes.includes(b.recurrence_type) ? b.recurrence_type : null;
  const recurrence_end_date = recurrence_type && b.recurrence_end_date && !isNaN(Date.parse(b.recurrence_end_date))
    ? b.recurrence_end_date
    : null;

  return {
    title: parsed.title,
    description: parsed.description ?? null,
    start_datetime: parsed.start_datetime,
    end_datetime: parsed.end_datetime,
    attendees: [...new Set(parsed.attendees.map((email) => email.toLowerCase()))],
    time_zone: parsed.time_zone ?? null,
    recurrence_type,
    recurrence_end_date,
  };
}

/** PUT /google/meetings/:id takes the same full body as create (the edit modal sends every field). */
export const toUpdateInput = toCreateInput;

export interface MeetingResponse {
  id: number;
  title: string;
  description: string | null;
  /** ISO 8601 in UTC ("…Z") */
  start_datetime: string;
  end_datetime: string;
  attendees: string[] | null;
  google_event_id: string | null;
  meet_link: string | null;
  /** IANA zone the meeting was scheduled in, or null (older meetings) */
  time_zone: string | null;
  status: string;
  created_by: number | null;
  creator_name?: string | null;
}

export function toResponse(row: Record<string, any> | null): MeetingResponse | null {
  if (!row) return null;
  return {
    id: row.id,
    title: row.title,
    description: row.description ?? null,
    start_datetime: fromDbUtc(row.start_datetime) as string,
    end_datetime: fromDbUtc(row.end_datetime) as string,
    attendees: Array.isArray(row.attendees) ? row.attendees : [],
    google_event_id: row.google_event_id ?? null,
    meet_link: row.meet_link ?? null,
    time_zone: row.time_zone ?? null,
    status: row.status,
    created_by: row.created_by ?? null,
    creator_name: row.creator_name ?? null,
  };
}

export function toResponseList(rows: Record<string, any>[]): MeetingResponse[] {
  return rows.map((r) => toResponse(r) as MeetingResponse);
}

const instantOutSchema = z.string().datetime().openapi({
  description: "Exact instant, always returned in UTC. Show it in the viewer's own timezone.",
  example: '2026-11-28T04:15:00.000Z',
});

export const meetingResponseSchema = z
  .object({
    id: z.number().int(),
    title: z.string(),
    description: z.string().nullable(),
    start_datetime: instantOutSchema,
    end_datetime: instantOutSchema,
    attendees: z.array(z.string().email()),
    google_event_id: z.string().nullable(),
    meet_link: z.string().url().nullable(),
    time_zone: z.string().nullable().openapi({
      description: 'IANA zone the meeting was scheduled in, or null (older meetings).',
      example: 'America/New_York',
    }),
    status: z.enum(['scheduled', 'cancelled']),
    created_by: z.number().int().nullable(),
    creator_name: z.string().nullable().optional(),
  })
  .openapi('Meeting');
