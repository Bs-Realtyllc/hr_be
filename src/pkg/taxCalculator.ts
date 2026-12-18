import type { TaxSlab } from '../../drizzle/schema';

// Fallback slabs (FY 2082/83, single) for callers that don't pass the ones stored in
// payroll_settings. Rates are percentages; upTo null = no upper bound.
export const DEFAULT_TAX_SLABS: TaxSlab[] = [
  { upTo: 500000, rate: 1 },
  { upTo: 700000, rate: 10 },
  { upTo: 1000000, rate: 20 },
  { upTo: 2000000, rate: 30 },
  { upTo: 5000000, rate: 36 },
  { upTo: null, rate: 39 },
];

export interface TaxOptions {
  // SSF contributors are exempt from the 1% social security tax on the first slab.
  skipFirstSlab?: boolean;
}

/** Progressive annual income tax. Not rounded, so callers can take differences (marginal tax). */
export function annualTaxExact(taxableIncome: number, slabs: TaxSlab[] = DEFAULT_TAX_SLABS, opts: TaxOptions = {}): number {
  if (!taxableIncome || taxableIncome <= 0) return 0;
  let tax = 0;
  let lower = 0;
  slabs.forEach((slab, i) => {
    const upTo = slab.upTo == null ? Infinity : Number(slab.upTo);
    if (taxableIncome <= lower) return;
    const slice = Math.min(taxableIncome, upTo) - lower;
    const rate = i === 0 && opts.skipFirstSlab ? 0 : Number(slab.rate);
    tax += slice * (rate / 100);
    lower = upTo;
  });
  return tax;
}

export function estimateAnnualTax(taxableIncome: number, slabs: TaxSlab[] = DEFAULT_TAX_SLABS, opts: TaxOptions = {}): number {
  return Math.round(annualTaxExact(taxableIncome, slabs, opts));
}

export function toAnnualSalary(salary: number, payFrequency: string): number {
  if (!salary) return 0;
  if (payFrequency === 'biweekly') return salary * 26;
  if (payFrequency === 'weekly') return salary * 52;
  return salary * 12;
}
