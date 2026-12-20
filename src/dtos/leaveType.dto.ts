import { z } from 'zod';
import { bindAndValidate } from '../pkg/validation';

const bodySchema = z.object({
  name: z.string().trim().min(1, 'name is required').max(80, 'name must be at most 80 characters'),
  accrual: z.enum(['monthly', 'yearly', 'per_leave', 'none']),
  days: z.number().min(0).max(366),
  carry_over: z.enum(['all', 'limit', 'none']),
  carry_over_limit: z.number().min(0).max(366).nullable(),
  paid: z.boolean(),
  applies_to: z.enum(['all', 'female', 'male']),
  active: z.boolean().optional().default(true),
});

export interface LeaveTypeInput {
  name: string;
  accrual: 'monthly' | 'yearly' | 'per_leave' | 'none';
  days: number;
  carry_over: 'all' | 'limit' | 'none';
  carry_over_limit: number | null;
  paid: boolean;
  applies_to: 'all' | 'female' | 'male';
  active: boolean;
}

export interface LeaveTypeResponse {
  key: string;
  name: string;
  accrual: string;
  days: number;
  carry_over: string;
  carry_over_limit: number | null;
  paid: boolean;
  applies_to: string;
  active: boolean;
}

export function toInput(body: unknown): LeaveTypeInput {
  const parsed = bindAndValidate(bodySchema, body);
  return {
    name: parsed.name,
    accrual: parsed.accrual,
    days: parsed.days,
    carry_over: parsed.carry_over,
    carry_over_limit: parsed.carry_over_limit,
    paid: parsed.paid,
    applies_to: parsed.applies_to,
    active: parsed.active,
  };
}

export function toResponse(row: Record<string, any>): LeaveTypeResponse {
  return {
    key: row.key,
    name: row.name,
    accrual: row.accrual,
    days: Number(row.days),
    carry_over: row.carry_over,
    carry_over_limit: row.carry_over_limit != null ? Number(row.carry_over_limit) : null,
    paid: Boolean(row.paid),
    applies_to: row.applies_to,
    active: Boolean(row.active),
  };
}

export function toResponseList(rows: Record<string, any>[]): LeaveTypeResponse[] {
  return rows.map(toResponse);
}
