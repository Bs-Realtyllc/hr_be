import type { TaxSlab } from '../../../drizzle/schema';

export type PayFrequency = 'monthly' | 'biweekly' | 'weekly';

// ── Inputs ────────────────────────────────────────────────────────────────────

export interface AnnualSalaryInput {
  salary: number;
  payFrequency: PayFrequency | string;
}

export interface TaxInput {
  annualIncome: number;
  /** Slabs from payroll_settings; DEFAULT_TAX_SLABS when omitted. */
  slabs?: TaxSlab[];
  /** SSF contributors are exempt from the 1% social security tax on the first slab. */
  skipFirstSlab?: boolean;
}

// ── Results ───────────────────────────────────────────────────────────────────

export interface TaxEstimate {
  annualTax: number;
  monthlyTax: number;
  /** Effective rate as a percentage rounded to 1 decimal place, e.g. 8.3 */
  effectiveRate: number;
}
