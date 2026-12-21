// Pure pay-run calculation for one employee in one BS month — no DB access, so it can be
// exercised directly. See docs/Pay_Run_Prototype_Spec_v1.0.pdf §Calculation rules, with the
// team's amendments: salary = basic; leave deduction subtracted once (base is NOT also
// pro-rated for unpaid leave); bonuses/allowances/fines from payroll_adjustments; TDS on
// annualised basic plus this month's OT, bonus and allowances; SSF members skip the 1% slab.

import type { TaxSlabSet } from '../../drizzle/schema';
import { toMonthlySalary } from '../lib/payroll';
import { annualTaxExact } from '../lib/tax';

export const BLOCKING_WARNINGS = ['NEGATIVE_NET', 'MISSING_SALARY'] as const;
export type PayRunWarning = 'NEGATIVE_NET' | 'MISSING_SALARY' | 'MISSING_PAN' | 'UNRECONCILED_OT';

export interface PayRunRates {
  pfEmployeeRate: number; // percentages, e.g. 10
  pfEmployerRate: number;
  ssfEmployeeRate: number;
  ssfEmployerRate: number;
  taxSlabs: TaxSlabSet;
}

export interface PayRunCalcInput {
  period: { startDate: string; endDate: string; daysInMonth: number }; // AD dates, YYYY-MM-DD
  employee: {
    startDate: string | null;
    exitDate: string | null; // last working day, if offboarding
    retirementScheme: 'none' | 'pf' | 'ssf';
    maritalStatus: 'single' | 'married';
    hasPan: boolean;
  };
  compensation: { salary: number; payFrequency: string } | null;
  unpaidLeaveDays: number;
  overtimePay: number;
  hasUnreconciledOvertime: boolean;
  allowances: number;
  bonus: number;
  otherDeductions: number; // fines + deductions, positive number
  rates: PayRunRates;
}

export interface PayRunCalcResult {
  daysInMonth: number;
  paidDays: number;
  unpaidLeaveDays: number;
  baseSalary: number;
  overtimePay: number;
  allowances: number;
  bonus: number;
  leaveDeduction: number;
  grossSalary: number;
  pfEmployee: number;
  pfEmployer: number;
  ssfEmployee: number;
  ssfEmployer: number;
  tdsAmount: number;
  otherDeductions: number;
  netSalary: number;
  warnings: PayRunWarning[];
}

const DAY_MS = 24 * 60 * 60 * 1000;
const round2 = (n: number) => Math.round(n * 100) / 100;
const toUtc = (d: string) => Date.UTC(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1, Number(d.slice(8, 10)));

/** Days the employee was on the books inside the period (inclusive), 0 if none. */
export function employedDays(periodStart: string, periodEnd: string, joined: string | null, exited: string | null): number {
  const from = Math.max(toUtc(periodStart), joined ? toUtc(joined) : -Infinity);
  const to = Math.min(toUtc(periodEnd), exited ? toUtc(exited) : Infinity);
  return to < from ? 0 : Math.round((to - from) / DAY_MS) + 1;
}

export function calculatePayRunItem(input: PayRunCalcInput): PayRunCalcResult {
  const { period, employee, rates } = input;
  const warnings: PayRunWarning[] = [];
  if (!employee.hasPan) warnings.push('MISSING_PAN');
  if (input.hasUnreconciledOvertime) warnings.push('UNRECONCILED_OT');

  const days = period.daysInMonth;
  const employed = employedDays(period.startDate, period.endDate, employee.startDate, employee.exitDate);
  const unpaid = Math.min(Math.max(input.unpaidLeaveDays, 0), employed);

  if (!input.compensation) {
    warnings.unshift('MISSING_SALARY');
    const zero = 0;
    return {
      daysInMonth: days, paidDays: employed - unpaid, unpaidLeaveDays: unpaid,
      baseSalary: zero, overtimePay: zero, allowances: zero, bonus: zero, leaveDeduction: zero, grossSalary: zero,
      pfEmployee: zero, pfEmployer: zero, ssfEmployee: zero, ssfEmployer: zero, tdsAmount: zero,
      otherDeductions: zero, netSalary: zero, warnings,
    };
  }

  // Earnings
  const monthlyBasic = toMonthlySalary({ salary: input.compensation.salary, payFrequency: input.compensation.payFrequency });
  const perDay = monthlyBasic / days;
  const baseSalary = round2(employed >= days ? monthlyBasic : perDay * employed);
  const leaveDeduction = round2(perDay * unpaid);
  const overtimePay = round2(input.overtimePay);
  const allowances = round2(input.allowances);
  const bonus = round2(input.bonus);
  const grossSalary = round2(baseSalary + overtimePay + allowances + bonus - leaveDeduction);

  // Retirement contributions on the basic actually earned this month.
  const earnedBasic = Math.max(baseSalary - leaveDeduction, 0);
  const pct = (rate: number) => round2(earnedBasic * (Number(rate) / 100));
  const isPf = employee.retirementScheme === 'pf';
  const isSsf = employee.retirementScheme === 'ssf';
  const pfEmployee = isPf ? pct(rates.pfEmployeeRate) : 0;
  const pfEmployer = isPf ? pct(rates.pfEmployerRate) : 0;
  const ssfEmployee = isSsf ? pct(rates.ssfEmployeeRate) : 0;
  const ssfEmployer = isSsf ? pct(rates.ssfEmployerRate) : 0;

  // TDS: regular monthly share of tax on annualised basic, plus the full marginal tax on
  // this month's one-off taxable earnings (OT, bonus, allowances).
  const slabs = employee.maritalStatus === 'married' ? rates.taxSlabs.married : rates.taxSlabs.single;
  const taxOpts = { skipFirstSlab: isSsf };
  const annualBasic = monthlyBasic * 12;
  const oneOffs = overtimePay + allowances + bonus;
  const regularAnnualTax = annualTaxExact({ annualIncome: annualBasic, slabs, ...taxOpts });
  const withOneOffs = annualTaxExact({ annualIncome: annualBasic + oneOffs, slabs, ...taxOpts });
  const tdsAmount = round2(regularAnnualTax / 12 + (withOneOffs - regularAnnualTax));

  const otherDeductions = round2(Math.max(input.otherDeductions, 0));
  const netSalary = round2(grossSalary - pfEmployee - ssfEmployee - tdsAmount - otherDeductions);
  if (netSalary < 0) warnings.unshift('NEGATIVE_NET');

  return {
    daysInMonth: days, paidDays: employed - unpaid, unpaidLeaveDays: unpaid,
    baseSalary, overtimePay, allowances, bonus, leaveDeduction, grossSalary,
    pfEmployee, pfEmployer, ssfEmployee, ssfEmployer, tdsAmount, otherDeductions, netSalary, warnings,
  };
}

export const hasBlockingWarning = (warnings: string[] | null | undefined) =>
  !!warnings?.some((w) => (BLOCKING_WARNINGS as readonly string[]).includes(w));
