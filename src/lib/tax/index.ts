import type { AnnualSalaryInput, TaxInput, TaxEstimate, TaxBracket } from './models';

export * from './models';

// ── Nepal progressive tax brackets (FY 2081/82) ───────────────────────────────

export const TAX_BRACKETS: TaxBracket[] = [
  { upTo:  500_000, rate: 0.01 },
  { upTo:  700_000, rate: 0.10 },
  { upTo: 1_000_000, rate: 0.20 },
  { upTo: 2_000_000, rate: 0.30 },
  { upTo: Infinity,  rate: 0.36 },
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

/**
 * Applies Nepal's progressive brackets to the given taxable income.
 * Returns the total annual tax as a whole-rupee integer.
 */
export function estimateAnnualTax({ annualIncome }: TaxInput): number {
  if (!annualIncome || annualIncome <= 0) return 0;
  let tax  = 0;
  let lower = 0;
  for (const { upTo, rate } of TAX_BRACKETS) {
    if (annualIncome <= lower) break;
    const slice = Math.min(annualIncome, upTo) - lower;
    tax  += slice * rate;
    lower = upTo;
  }
  return Math.round(tax);
}

/**
 * Returns the full tax estimate for an employee: annual tax, monthly tax,
 * and the effective rate as a percentage.
 */
export function estimateTax({ annualIncome }: TaxInput): TaxEstimate {
  const annualTax    = estimateAnnualTax({ annualIncome });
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
