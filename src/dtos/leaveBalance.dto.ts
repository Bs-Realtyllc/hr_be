import { z } from 'zod';
import { bindAndValidate } from '../pkg/validation';

export const adjustmentSchema = z.object({
  employee_id: z.number().int().positive(),
  leave_type: z.string().trim().min(1),
  days: z.number().refine((n) => n !== 0 && Number.isInteger(n * 2) && Math.abs(n) <= 366, {
    message: 'days must be a non-zero whole or half number, up to 366',
  }),
  reason: z.string().trim().min(1, 'reason is required').max(255, 'reason must be at most 255 characters'),
});

export const importRowSchema = z.object({
  employee_id: z.number().int().positive(),
  leave_type: z.string().trim().min(1),
  remaining: z.number().min(0),
});

export const importSchema = z.object({
  rows: z.array(importRowSchema).min(1),
});

export interface AdjustmentInput {
  employee_id: number;
  leave_type: string;
  days: number;
  reason: string;
}

export interface ImportInput {
  rows: { employee_id: number; leave_type: string; remaining: number }[];
}

export function toAdjustmentInput(body: unknown): AdjustmentInput {
  return bindAndValidate(adjustmentSchema, body);
}

export function toImportInput(body: unknown): ImportInput {
  return bindAndValidate(importSchema, body);
}

export interface AdjustmentResponse {
  id: number;
  leave_type: string;
  days: number;
  reason: string;
  created_at: string;
  created_by: string | null;
}

export function toAdjustmentResponse(row: Record<string, any>): AdjustmentResponse {
  return {
    id: row.id,
    leave_type: row.leave_type,
    days: Number(row.days),
    reason: row.reason,
    created_at: row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at),
    created_by: row.created_by ?? null,
  };
}

export function toAdjustmentResponseList(rows: Record<string, any>[]): AdjustmentResponse[] {
  return rows.map(toAdjustmentResponse);
}
