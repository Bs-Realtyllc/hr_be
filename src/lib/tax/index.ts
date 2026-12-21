import type { TaxSlab } from '../../../drizzle/schema';
import type { AnnualSalaryInput, TaxInput, TaxEstimate } from './models';

export * from './models';

// ── Nepal progressive tax slabs (FY 2082/83, single) ──────────────────────────
// Fallback for callers that don't pass the slabs stored in payroll_settings.
// Rates are percentages; upTo null = no upper bound.

export const DEFAULT_TAX_SLABS: TaxSlab[] = [
  { upTo: 500000, rate: 1 },
  { upTo: 700000, rate: 10 },
  { upTo: 1000000, rate: 20 },
  { upTo: 2000000, rate: 30 },
  { upTo: 5000000, rate: 36 },
  { upTo: null, rate: 39 },
];

// ── Core calculations (pure, synchronous) ─────────────────────────────────────

/**
 * Converts a periodic salary figure to its annual equivalent.
 */
export function toAnnualSalary({ salary, payFrequency }: AnnualSalaryInput): number {
  if (!salary) return 0;
  if (payFrequency === 'biweekly') return salary * 26;
  if (payFrequency === 'weekly')   return salary * 52;
  return salary * 12;
}

/** Progressive annual income tax. Not rounded, so callers can take differences (marginal tax). */
export function annualTaxExact({ annualIncome, slabs = DEFAULT_TAX_SLABS, skipFirstSlab = false }: TaxInput): number {
  if (!annualIncome || annualIncome <= 0) return 0;
  let tax = 0;
  let lower = 0;
  slabs.forEach((slab, i) => {
    const upTo = slab.upTo == null ? Infinity : Number(slab.upTo);
    if (annualIncome <= lower) return;
    const slice = Math.min(annualIncome, upTo) - lower;
    const rate = i === 0 && skipFirstSlab ? 0 : Number(slab.rate);
    tax += slice * (rate / 100);
    lower = upTo;
  });
  return tax;
}

/** Total annual tax as a whole-rupee integer. */
export function estimateAnnualTax(input: TaxInput): number {
  return Math.round(annualTaxExact(input));
}

/**
 * Returns the full tax estimate for an employee: annual tax, monthly tax,
 * and the effective rate as a percentage.
 */
export function estimateTax(input: TaxInput): TaxEstimate {
  const { annualIncome } = input;
  const annualTax    = estimateAnnualTax(input);
  const monthlyTax   = Math.round(annualTax / 12);
  const effectiveRate =
    annualIncome > 0
      ? Number(((annualTax / annualIncome) * 100).toFixed(1))
      : 0;
  return { annualTax, monthlyTax, effectiveRate };
}

// ── Batch processor ───────────────────────────────────────────────────────────

export async function estimateTaxBatch(inputs: TaxInput[]): Promise<TaxEstimate[]> {
  return Promise.all(inputs.map((input) => Promise.resolve(estimateTax(input))));
}
