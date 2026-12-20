export type PayFrequency = 'monthly' | 'biweekly' | 'weekly';

// ── Inputs ────────────────────────────────────────────────────────────────────

export interface SalaryNormInput {
  salary: number | string | null | undefined;
  payFrequency: PayFrequency | string | null | undefined;
}

export interface OvertimeInput {
  monthlySalary: number;
  hours: number | string;
}

export interface LeaveDeductionInput {
  monthlySalary: number;
  /** Days taken beyond the available balance */
  excessDays: number;
}

export interface YearEndBonusInput {
  monthlySalary: number;
  remainingDays: number;
}

// ── Results ───────────────────────────────────────────────────────────────────

export interface OvertimeResult {
  hourlyRate: number;
  overtimeHourlyRate: number;
  amount: number;
}

export interface LeaveDeductionResult {
  dailyRate: number;
  amount: number;
}

export interface YearEndBonusResult {
  dailyRate: number;
  amount: number;
}
