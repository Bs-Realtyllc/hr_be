import '../openapi/zod-extend';
import { z } from 'zod';
import AppError from '../pkg/AppError';
import { bindAndValidate } from '../pkg/validation';

const PAY_FREQUENCIES = ['monthly', 'biweekly', 'weekly'] as const;

export const salarySchema = z
  .object({
    salary: z.coerce.number().nonnegative().nullable(),
    pay_frequency: z.enum(PAY_FREQUENCIES).openapi({ description: "Defaults to 'monthly'." }),
  })
  .openapi('SalaryUpdateInput');

export const passwordResetBodySchema = z
  .object({ password: z.string().min(6) })
  .openapi('AdminPasswordResetInput');

export const payrollEmployeeSchema = z
  .object({
    id: z.number().int(),
    name: z.string(),
    designation: z.string().nullable(),
    department: z.string().nullable(),
    role: z.enum(['admin', 'lead', 'employee', 'intern']),
    salary: z.number().nullable(),
    pay_frequency: z.enum(PAY_FREQUENCIES).nullable(),
  })
  .openapi('PayrollEmployee');

export const payrollSummaryRowSchema = z
  .object({
    id: z.number().int(),
    name: z.string(),
    designation: z.string().nullable(),
    department: z.string().nullable(),
    role: z.enum(['admin', 'lead', 'employee', 'intern']),
    base_monthly: z.number(),
    overtime_pay: z.number(),
    leave_deduction: z.number().openapi({ description: 'Negative or zero.' }),
    leave_bonus: z.number(),
    net_pay: z.number().openapi({ description: 'base_monthly + overtime_pay + leave_deduction + leave_bonus, for the current month.' }),
  })
  .openapi('PayrollSummaryRow');

export const payrollAdjustmentSchema = z
  .object({
    id: z.number().int(),
    employee_id: z.number().int(),
    employee_name: z.string(),
    designation: z.string().nullable(),
    type: z.enum(['overtime_pay', 'leave_deduction', 'leave_bonus']),
    title: z.string(),
    amount: z.number(),
    year: z.number().int().nullable(),
    month: z.number().int().nullable(),
    reference_type: z.string().nullable(),
    reference_id: z.number().int().nullable(),
    notes: z.string().nullable(),
    created_at: z.string().datetime(),
  })
  .openapi('PayrollAdjustment');

export const yearEndBonusResponseSchema = z
  .object({
    year: z.number().int(),
    processed: z.number().int().openapi({ description: 'Employees who received a bonus in this run.' }),
    total_bonus: z.number(),
    details: z.array(
      z.object({ employee_id: z.number().int(), name: z.string(), remaining_days: z.number(), amount: z.number() })
    ),
  })
  .openapi('YearEndBonusResponse');

export const payrollTaxRowSchema = z
  .object({
    id: z.number().int(),
    name: z.string(),
    designation: z.string().nullable(),
    department: z.string().nullable(),
    role: z.enum(['admin', 'lead', 'employee', 'intern']),
    panNo: z.string().nullable(),
    salary: z.number().nullable(),
    pay_frequency: z.enum(PAY_FREQUENCIES).nullable(),
    amount: z.number().openapi({ description: 'Monthly pay for this month — stored override if set, else derived from salary.' }),
    tax_amount: z.number().openapi({ description: 'Tax for this month — stored override if set, else estimated.' }),
    tax_perc: z.number().openapi({ description: "Effective tax rate for this month, as a percentage — stored override if set, else estimated." }),
    annual_salary: z.number(),
    estimated_annual_tax: z.number().openapi({ description: "Simplified estimate based on Nepal's individual income tax slabs (NPR), not a substitute for a real tax engine." }),
    estimated_monthly_tax: z.number(),
  })
  .openapi('PayrollTaxRow');

export const financialReportRowSchema = z
  .object({
    id: z.number().int(),
    name: z.string(),
    designation: z.string().nullable(),
    department: z.string().nullable(),
    role: z.enum(['admin', 'lead', 'employee', 'intern']),
    base_salary: z.number(),
    overtime_pay: z.number(),
    deducted_amount: z.number(),
    tax_amount: z.number(),
    total_payable: z.number().openapi({ description: 'base_salary + overtime_pay - deducted_amount - tax_amount.' }),
  })
  .openapi('FinancialReportRow');

export interface UpdateSalaryInput {
  salary: number | null;
  pay_frequency: (typeof PAY_FREQUENCIES)[number];
}

export function toUpdateSalaryInput(body: unknown): UpdateSalaryInput {
  const b = body as Record<string, any>;
  const parsed = bindAndValidate(salarySchema, {
    salary: b?.salary ?? null,
    pay_frequency: b?.pay_frequency ?? 'monthly',
  });
  return { salary: parsed.salary ?? null, pay_frequency: parsed.pay_frequency };
}

export function validatePasswordReset(password: unknown): string {
  if (typeof password !== 'string' || password.length < 6) {
    throw new AppError('Password must be at least 6 characters', 400);
  }
  return password;
}

export const taxProfileSchema = z
  .object({
    month: z.coerce.number().int().min(1).max(12),
    year: z.coerce.number().int().min(2000).max(2100),
    amount: z.coerce.number().nonnegative().nullable().openapi({ description: 'Override for this month\'s pay. Null clears the override, falling back to the derived value.' }),
    tax_amount: z.coerce.number().nonnegative().nullable().openapi({ description: "Override for this month's tax. Null clears the override, falling back to the estimate." }),
    tax_perc: z.coerce.number().nonnegative().nullable().openapi({ description: 'Override for the effective tax rate (%). Null clears the override.' }),
  })
  .openapi('TaxProfileInput', { description: 'Upserts on (employee_id, month, year).' });

export interface TaxProfileInput {
  month: number;
  year: number;
  amount: number | null;
  tax_amount: number | null;
  tax_perc: number | null;
}

export function toTaxProfileInput(body: unknown): TaxProfileInput {
  const b = body as Record<string, any>;
  if (b?.month == null || b?.year == null) {
    throw new AppError('month and year are required', 400);
  }
  const parsed = bindAndValidate(taxProfileSchema, {
    month: b.month,
    year: b.year,
    amount: b?.amount ?? null,
    tax_amount: b?.tax_amount ?? null,
    tax_perc: b?.tax_perc ?? null,
  });
  return {
    month: parsed.month,
    year: parsed.year,
    amount: parsed.amount ?? null,
    tax_amount: parsed.tax_amount ?? null,
    tax_perc: parsed.tax_perc ?? null,
  };
}

const payProfileSchema = z.object({
  retirement_scheme: z.enum(['none', 'pf', 'ssf']),
  marital_status: z.enum(['single', 'married']),
});
export type PayProfileInput = z.infer<typeof payProfileSchema>;
export function toPayProfileInput(body: unknown): PayProfileInput {
  return bindAndValidate(payProfileSchema, body ?? {});
}
