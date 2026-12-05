import '../openapi/zod-extend';
import { z } from 'zod';
import { bindAndValidate } from '../pkg/validation';

export const MAX_IMPORT_ROWS = 500;

const halfDays = (label: string) =>
  z.coerce
    .number({ error: `${label} must be a number` })
    .min(-366, `${label} can be at least -366`)
    .max(366, `${label} can be at most 366`)
    .refine((n) => Number.isInteger(n * 2), `${label} must be in whole or half days (e.g. 1 or 1.5)`);

const employeeId = z.coerce.number().int().positive().openapi({ example: 12 });
const leaveType = z.string().trim().min(1, 'leave_type is required').max(40).openapi({ example: 'sick' });

export const adjustBodySchema = z
  .object({
    employee_id: employeeId,
    leave_type: leaveType,
    days: halfDays('Days')
      .refine((n) => n !== 0, 'Days cannot be 0')
      .openapi({ example: -1, description: 'Days to add (positive) or take away (negative) from this year’s balance.' }),
    reason: z.string().trim().min(1, 'A reason is required').max(200).openapi({ example: 'Correction: leave taken before the app' }),
  })
  .openapi('LeaveBalanceAdjustRequest');

export const importBodySchema = z
  .object({
    rows: z
      .array(
        z.object({
          employee_id: employeeId,
          leave_type: leaveType,
          remaining: halfDays('Remaining').openapi({ example: 7.5, description: 'Days the employee has left today, including this month’s earning.' }),
        }),
      )
      .min(1, 'Add at least one row')
      .max(MAX_IMPORT_ROWS, `At most ${MAX_IMPORT_ROWS} rows at a time`),
    reason: z.string().trim().max(150).optional().openapi({ example: 'Starting balance from the 2026 leave sheet' }),
  })
  .openapi('LeaveBalanceImportRequest');

export const adjustmentsQuerySchema = z.object({ employee_id: employeeId });

export const adjustResponseSchema = z.object({ remaining: z.number() }).openapi('LeaveBalanceAdjustResponse');
export const importResponseSchema = z
  .object({ updated: z.number().int(), unchanged: z.number().int() })
  .openapi('LeaveBalanceImportResponse');
export const adjustmentSchema = z
  .object({
    id: z.number().int(),
    leave_type: z.string(),
    days: z.number(),
    reason: z.string(),
    created_at: z.string().datetime(),
    created_by: z.string().nullable(),
  })
  .openapi('LeaveBalanceAdjustment');

export type AdjustInput = z.infer<typeof adjustBodySchema>;
export type ImportInput = z.infer<typeof importBodySchema>;

export const toAdjustInput = (body: unknown): AdjustInput => bindAndValidate(adjustBodySchema, body);
export const toImportInput = (body: unknown): ImportInput => bindAndValidate(importBodySchema, body);
export const toAdjustmentsQuery = (query: unknown) => bindAndValidate(adjustmentsQuerySchema, query);
