import { z } from 'zod';
import { bindAndValidate } from '../pkg/validation';
import type { TaxSlabSet } from '../../drizzle/schema';

const bsYear = z.coerce.number().int().min(2000).max(2200);
const bsMonth = z.coerce.number().int().min(1).max(12);
const fiscalYear = z.string().regex(/^\d{4}\/\d{2}$/, 'fiscal_year must look like 2083/84');
const dateString = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'must be a date in YYYY-MM-DD format');

// ── Runs ──

const createRunSchema = z.object({
  bs_year: bsYear,
  bs_month: bsMonth,
  // Accepted for spec compatibility; recurring items aren't modelled in the prototype.
  copy_recurring: z.coerce.boolean().optional().default(false),
});
export type CreateRunInput = z.infer<typeof createRunSchema>;
export const toCreateRunInput = (body: unknown): CreateRunInput => bindAndValidate(createRunSchema, body ?? {});

const periodQuerySchema = z.object({ bs_year: bsYear, bs_month: bsMonth });
export const toPeriodQuery = (q: unknown) => bindAndValidate(periodQuerySchema, q ?? {});

const listRunsSchema = z.object({
  fiscal_year: fiscalYear.optional(),
  status: z.enum(['open', 'processing', 'paid', 'locked']).optional(),
  page: z.coerce.number().int().min(1).optional().default(1),
  page_size: z.coerce.number().int().min(1).max(100).optional().default(12),
});
export const toListRunsQuery = (q: unknown) => bindAndValidate(listRunsSchema, q ?? {});

export const PAY_RUN_ACTIONS = ['calculate', 'reopen', 'mark_paid', 'lock'] as const;
export type PayRunAction = (typeof PAY_RUN_ACTIONS)[number];
const statusSchema = z.object({
  action: z.enum(PAY_RUN_ACTIONS),
  paid_on: dateString.optional().nullable(),
});
export const toStatusInput = (body: unknown) => bindAndValidate(statusSchema, body ?? {});

export const toId = (raw: unknown) =>
  bindAndValidate(z.coerce.number().int().positive(), raw, 'Invalid id');

const fiscalYearQuerySchema = z.object({ fiscal_year: fiscalYear.optional() });
export const toFiscalYearQuery = (q: unknown) => bindAndValidate(fiscalYearQuerySchema, q ?? {});

const slipsQuerySchema = z.object({
  fiscal_year: fiscalYear.optional(),
  employee_id: z.coerce.number().int().positive().optional(),
});
export const toSlipsQuery = (q: unknown) => bindAndValidate(slipsQuerySchema, q ?? {});

// ── Settings ──

const rate = z.coerce.number().min(0).max(100);
const slab = z.object({ upTo: z.coerce.number().positive().nullable(), rate });
const slabList = z
  .array(slab)
  .min(1, 'at least one tax slab is required')
  .refine((s) => s[s.length - 1].upTo === null, 'the last slab must have no upper limit (upTo: null)')
  .refine(
    (s) => s.slice(0, -1).every((x, i) => x.upTo !== null && (i === 0 || x.upTo > (s[i - 1].upTo as number))),
    'slab limits must be increasing and only the last one may be open-ended',
  );

const settingsSchema = z.object({
  pf_employee_rate: rate,
  pf_employer_rate: rate,
  ssf_employee_rate: rate,
  ssf_employer_rate: rate,
  tax_slabs: z.object({ single: slabList, married: slabList }),
});
export type PayrollSettingsInput = z.infer<typeof settingsSchema> & { tax_slabs: TaxSlabSet };
export const toSettingsInput = (body: unknown) => bindAndValidate(settingsSchema, body ?? {}) as PayrollSettingsInput;

// ── Adjustments ──

const adjustmentSchema = z.object({
  employee_id: z.coerce.number().int().positive(),
  type: z.enum(['bonus', 'allowance', 'deduction', 'fine']),
  title: z.string().trim().min(1, 'title is required').max(150),
  amount: z.coerce.number().positive('amount must be greater than 0'),
  bs_year: bsYear,
  bs_month: bsMonth,
  notes: z.string().trim().max(2000).optional().nullable().transform((v) => v || null),
});
export type CreateAdjustmentInput = z.infer<typeof adjustmentSchema>;
export const toAdjustmentInput = (body: unknown): CreateAdjustmentInput => bindAndValidate(adjustmentSchema, body ?? {});
