import '../openapi/zod-extend';
import { z } from 'zod';
import AppError from '../pkg/AppError';
import { bindAndValidate, optionalNullable } from '../pkg/validation';
import { getWeekStartDate } from '../pkg/weekUtil';

export const createBodySchema = z
  .object({
    employee_id: z.coerce.number().int().positive(),
    title: z.string().trim().min(1),
    notes: optionalNullable(z.string()),
  })
  .openapi('WeeklyReportMetadata');

export const weeklyReportResponseSchema = z
  .object({
    id: z.number().int(),
    employee_id: z.number().int(),
    employee_name: z.string(),
    designation: z.string().nullable(),
    department: z.string().nullable(),
    title: z.string(),
    week_start_date: z.string().openapi({ description: 'Monday of the week the report was submitted in, derived server-side, not sent by the client.' }),
    file_name: z.string(),
    file_size: z.number().int().nullable(),
    notes: z.string().nullable(),
    submitted_at: z.string().datetime(),
  })
  .openapi('WeeklyReport');

export interface WeeklyReportCreateInput {
  employee_id: number;
  title: string;
  notes: string | null;
  week_start_date: string;
  file_name: string;
  file_path: string;
  file_size: number;
}

export function toCreateInput(body: unknown, file: Express.Multer.File): WeeklyReportCreateInput {
  const b = body as Record<string, any>;
  if (!b?.employee_id || !b?.title) {
    throw new AppError('employee_id and title are required', 400);
  }

  const parsed = bindAndValidate(createBodySchema, { ...b, notes: b.notes || null });

  return {
    employee_id: parsed.employee_id,
    title: parsed.title,
    notes: parsed.notes ?? null,
    week_start_date: getWeekStartDate(),
    file_name: file.originalname,
    file_path: file.path,
    file_size: file.size,
  };
}

export interface WeeklyReportResponse {
  id: number;
  employee_id: number;
  employee_name: string;
  designation: string | null;
  department: string | null;
  title: string;
  week_start_date: string;
  file_name: string;
  file_size: number | null;
  notes: string | null;
  submitted_at: Date;
}
