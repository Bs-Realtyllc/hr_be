import '../openapi/zod-extend';
import { z } from 'zod';
import { bindAndValidate } from '../pkg/validation';
import { keepsBalance } from '../pkg/leaveBalance';
import type { LeaveTypeFields, LeaveTypeRow } from '../repositories/leaveType.repository';

const halfDays = (label: string) =>
  z.coerce
    .number({ error: `${label} must be a number` })
    .min(0, `${label} cannot be negative`)
    .refine((n) => Number.isInteger(n * 2), `${label} must be in whole or half days (e.g. 1 or 1.5)`);

const ACCRUAL = z.enum(['monthly', 'yearly', 'per_leave', 'none']);

const fieldsSchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(80, 'Name can be at most 80 characters').openapi({ example: 'Paid Leave' }),
  accrual: ACCRUAL.openapi({ description: "How it's given: 'monthly' (days earned each month), 'yearly' (all days on 1 January), 'per_leave' (up to `days` each time it's taken, e.g. bereavement; no balance kept), or 'none' (just recorded: no balance, no deduction for paid types)." }),
  days: halfDays('Days').openapi({ example: 1.5, description: 'Days per month (monthly), per year (yearly) or per request (per_leave). Whole or half days. Ignored for accrual none.' }),
  carry_over: z.enum(['all', 'limit', 'none']).openapi({ description: 'Unused days at year end: all carry over, up to carry_over_limit, or none.' }),
  carry_over_limit: halfDays('Carry-over limit').nullable().optional().openapi({ example: 10 }),
  paid: z.boolean().openapi({ description: 'Unpaid types are deducted from salary for every day taken.' }),
  applies_to: z.enum(['all', 'female', 'male']).openapi({ description: "'female' = not offered to men, 'male' = not offered to women." }),
});

const withRules = <T extends z.ZodType<z.infer<typeof fieldsSchema>>>(schema: T) =>
  schema
    .refine((b) => b.accrual !== 'monthly' || b.days <= 31, { message: 'Monthly days can be at most 31', path: ['days'] })
    .refine((b) => b.accrual !== 'yearly' || b.days <= 366, { message: 'Yearly days can be at most 366', path: ['days'] })
    .refine((b) => b.accrual !== 'per_leave' || (b.days > 0 && b.days <= 366), { message: 'Days each time must be between 0.5 and 366', path: ['days'] })
    .refine((b) => b.carry_over !== 'limit' || (b.carry_over_limit ?? 0) > 0, {
      message: 'Set how many days can carry over',
      path: ['carry_over_limit'],
    });

export const createBodySchema = withRules(fieldsSchema).openapi('LeaveTypeCreateInput');
export const updateBodySchema = withRules(fieldsSchema.extend({ active: z.boolean() })).openapi('LeaveTypeUpdateInput');

export const leaveTypeResponseSchema = z
  .object({
    key: z.string().openapi({ example: 'paid_leave', description: 'Stored on leave requests and balances; never changes.' }),
    name: z.string(),
    accrual: ACCRUAL,
    days: z.number(),
    carry_over: z.enum(['all', 'limit', 'none']),
    carry_over_limit: z.number().nullable(),
    paid: z.boolean(),
    applies_to: z.enum(['all', 'female', 'male']),
    active: z.boolean(),
  })
  .openapi('LeaveType');

function toFields(parsed: z.infer<typeof fieldsSchema>): Omit<LeaveTypeFields, 'active'> {
  return {
    name: parsed.name,
    accrual: parsed.accrual,
    days: parsed.accrual === 'none' ? 0 : parsed.days,
    // Only types with a yearly balance have anything to carry over.
    carryOver: keepsBalance(parsed.accrual) ? parsed.carry_over : 'none',
    carryOverLimit: keepsBalance(parsed.accrual) && parsed.carry_over === 'limit' ? parsed.carry_over_limit ?? null : null,
    paid: parsed.paid,
    appliesTo: parsed.applies_to,
  };
}

const pick = (b: Record<string, unknown>) => ({
  name: b?.name,
  accrual: b?.accrual,
  days: b?.days ?? 0,
  carry_over: b?.carry_over ?? 'none',
  carry_over_limit: b?.carry_over_limit ?? null,
  paid: b?.paid,
  applies_to: b?.applies_to ?? 'all',
});

export function toCreateInput(body: unknown): LeaveTypeFields {
  const b = body as Record<string, unknown>;
  return { ...toFields(bindAndValidate(createBodySchema, pick(b))), active: true };
}

export function toUpdateInput(body: unknown): LeaveTypeFields {
  const b = body as Record<string, unknown>;
  const parsed = bindAndValidate(updateBodySchema, { ...pick(b), active: b?.active });
  return { ...toFields(parsed), active: parsed.active };
}

export function toResponse(t: LeaveTypeRow) {
  return {
    key: t.key,
    name: t.name,
    accrual: t.accrual,
    days: t.days,
    carry_over: t.carryOver,
    carry_over_limit: t.carryOverLimit,
    paid: t.paid,
    applies_to: t.appliesTo,
    active: t.active,
  };
}
