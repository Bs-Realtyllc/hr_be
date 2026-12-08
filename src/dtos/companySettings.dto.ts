import '../openapi/zod-extend';
import { z } from 'zod';
import { bindAndValidate, optionalNullable } from '../pkg/validation';

const timeField = z.string().trim().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'must be in HH:MM (24-hour) format');

export const saveBodySchema = z
  .object({
    name: z.string().trim().min(1, 'Company name is required').openapi({ example: 'GITGI' }),
    email: z.string().trim().email('Invalid company email').openapi({ example: 'hello@gitgi.com' }),
    website: z.string().trim().min(1, 'Company website is required').openapi({ example: 'https://gitgi.com' }),
    work_start: optionalNullable(timeField).openapi({ example: '09:00' }),
    work_end: optionalNullable(timeField).openapi({ example: '17:00' }),
    late_grace_minutes: optionalNullable(z.coerce.number().int().min(0).max(120)).openapi({ description: 'Defaults to 15.' }),
  })
  // Working hours are either fully configured or not set up at all — a lone
  // start or end time isn't meaningful on its own.
  .refine((b) => Boolean(b.work_start) === Boolean(b.work_end), {
    message: 'Both start and end time are required to set working hours',
    path: ['work_end'],
  })
  .openapi('CompanySettingsSaveInput');

export const companySettingsResponseSchema = z
  .object({
    name: z.string().nullable().openapi({ example: 'GITGI' }),
    email: z.string().email().nullable().openapi({ example: 'hello@gitgi.com' }),
    website: z.string().nullable().openapi({ example: 'https://gitgi.com' }),
    work_start: z.string().nullable().openapi({ example: '09:00' }),
    work_end: z.string().nullable().openapi({ example: '17:00' }),
    late_grace_minutes: z.number().int().nullable(),
    updated_at: z.string().datetime().nullable(),
  })
  .openapi('CompanySettings', { description: 'Singleton company profile. All fields are null (except late_grace_minutes, which defaults to 15) until an admin saves it for the first time.' });

export const teamAccessMemberSchema = z
  .object({
    id: z.number().int(),
    name: z.string(),
    email: z.string().email(),
    designation: z.string().nullable(),
    role: z.enum(['admin', 'lead', 'employee', 'intern']),
    status: z.enum(['onboarding', 'active', 'on_leave', 'probation', 'offboarding', 'terminated']),
    start_date: z.string().nullable(),
  })
  .openapi('TeamAccessMember', { description: 'Read-only — every non-terminated employee. There is no revoke/grant action yet; this only lists who currently has an account.' });

export interface CompanySettingsSaveInput {
  name: string;
  email: string;
  website: string;
  workStart: string | null;
  workEnd: string | null;
  lateGraceMinutes: number | null;
}

export function toSaveInput(body: unknown): CompanySettingsSaveInput {
  const b = body as Record<string, unknown>;
  const parsed = bindAndValidate(saveBodySchema, {
    name: b?.name,
    email: b?.email,
    website: b?.website,
    work_start: b?.work_start,
    work_end: b?.work_end,
    late_grace_minutes: b?.late_grace_minutes,
  });

  return {
    name: parsed.name,
    email: parsed.email,
    website: parsed.website,
    workStart: parsed.work_start || null,
    workEnd: parsed.work_end || null,
    lateGraceMinutes: parsed.late_grace_minutes ?? 15,
  };
}
