import type {
  SalaryNormInput,
  OvertimeInput,
  OvertimeResult,
  LeaveDeductionInput,
  LeaveDeductionResult,
  YearEndBonusInput,
  YearEndBonusResult,
} from './models';

export * from './models';

// ── Constants ─────────────────────────────────────────────────────────────────

export const WORKING_DAYS_PER_MONTH = 26;
export const WORKING_HOURS_PER_DAY  = 8;
export const OVERTIME_MULTIPLIER    = 1.5;

// ── Helpers ───────────────────────────────────────────────────────────────────

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

// ── Core calculations (pure, synchronous) ─────────────────────────────────────

/**
 * Normalises any pay frequency to a monthly salary figure.
 * Returns 0 when salary is absent or zero.
 */
export function toMonthlySalary({ salary, payFrequency }: SalaryNormInput): number {
  const amount = Number(salary) || 0;
  if (!amount) return 0;
  if (payFrequency === 'biweekly') return (amount * 26) / 12;
  if (payFrequency === 'weekly')   return (amount * 52) / 12;
  return amount;
}

export function getDailyRate(monthlySalary: number): number {
  return monthlySalary / WORKING_DAYS_PER_MONTH;
}

export function getHourlyRate(monthlySalary: number): number {
  return monthlySalary / (WORKING_DAYS_PER_MONTH * WORKING_HOURS_PER_DAY);
}

export function calculateOvertimePay({ monthlySalary, hours }: OvertimeInput): OvertimeResult {
  const hourlyRate         = getHourlyRate(monthlySalary);
  const overtimeHourlyRate = round2(hourlyRate * OVERTIME_MULTIPLIER);
  const amount             = round2(overtimeHourlyRate * (Number(hours) || 0));
  return { hourlyRate: round2(hourlyRate), overtimeHourlyRate, amount };
}

export function calculateLeaveDeduction({ monthlySalary, excessDays }: LeaveDeductionInput): LeaveDeductionResult {
  const dailyRate = getDailyRate(monthlySalary);
  const amount    = round2(dailyRate * Math.max(Number(excessDays) || 0, 0));
  return { dailyRate: round2(dailyRate), amount };
}

export function calculateYearEndLeaveBonus({ monthlySalary, remainingDays }: YearEndBonusInput): YearEndBonusResult {
  const dailyRate = getDailyRate(monthlySalary);
  const amount    = round2(dailyRate * Math.max(Number(remainingDays) || 0, 0));
  return { dailyRate: round2(dailyRate), amount };
}

// ── Batch processors ──────────────────────────────────────────────────────────
// Each item in a batch is independent. Wrapping in Promise.all lets the caller
// await all results as one unit and compose them with other concurrent I/O
// (e.g. DB fetches running in parallel alongside the calculation sweep).

export async function calculateOvertimeBatch(inputs: OvertimeInput[]): Promise<OvertimeResult[]> {
  return Promise.all(inputs.map((input) => Promise.resolve(calculateOvertimePay(input))));
}

export async function calculateLeaveDeductionBatch(inputs: LeaveDeductionInput[]): Promise<LeaveDeductionResult[]> {
  return Promise.all(inputs.map((input) => Promise.resolve(calculateLeaveDeduction(input))));
}

export async function calculateYearEndBonusBatch(inputs: YearEndBonusInput[]): Promise<YearEndBonusResult[]> {
  return Promise.all(inputs.map((input) => Promise.resolve(calculateYearEndLeaveBonus(input))));
}
