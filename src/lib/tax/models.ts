export type PayFrequency = 'monthly' | 'biweekly' | 'weekly';

// ── Inputs ────────────────────────────────────────────────────────────────────

export interface AnnualSalaryInput {
  salary: number;
  payFrequency: PayFrequency | string;
}

export interface TaxInput {
  annualIncome: number;
}

// ── Results ───────────────────────────────────────────────────────────────────

export interface TaxEstimate {
  annualTax: number;
  monthlyTax: number;
  /** Effective rate as a percentage rounded to 1 decimal place, e.g. 8.3 */
  effectiveRate: number;
}

export interface TaxBracket {
  upTo: number;
  rate: number;
}
