import { db } from '../config/database';
import AppError from '../pkg/AppError';
import { nepalDateString } from '../pkg/timezone';
import { calculatePayRunItem, hasBlockingWarning, type PayRunRates } from '../pkg/payRunCalculator';
import * as payRunRepo from '../repositories/payRun.repository';
import * as payrollSettingsRepo from '../repositories/payrollSettings.repository';
import * as employeeTaxRepo from '../repositories/employeeTax.repository';
import type { PayRunAction, CreateAdjustmentInput, PayrollSettingsInput } from '../dtos/payRun.dto';

const money = (n: number) => n.toFixed(2);

async function loadRates(): Promise<PayRunRates> {
  const s = await payrollSettingsRepo.find();
  if (!s) throw new AppError('Payroll settings are missing — run the database migrations', 500);
  return s;
}

async function currentFiscalYear(): Promise<string> {
  const month = await payRunRepo.findCalendarMonthContaining(nepalDateString());
  if (!month) throw new AppError('Today is outside the seeded Nepali calendar (bs_calendar)', 500);
  return month.fiscalYear;
}

async function requireCalendarMonth(bsYear: number, bsMonth: number) {
  const month = await payRunRepo.findCalendarMonth(bsYear, bsMonth);
  if (!month) throw new AppError(`No Nepali calendar data for ${bsYear}/${bsMonth}`, 422, 'UNKNOWN_PERIOD');
  return month;
}

// ── Calendar & create ───────────────────────────────────────────────────────

export async function listCalendar(fiscalYear?: string | null) {
  const fy = fiscalYear || (await currentFiscalYear());
  const [months, fiscalYears, runs] = await Promise.all([
    payRunRepo.listCalendarByFiscalYear(fy),
    payRunRepo.listFiscalYears(),
    payRunRepo.listRuns({ fiscalYear: fy, page: 1, pageSize: 12 }),
  ]);
  const runByMonth = new Map(runs.items.map((r) => [`${r.bs_year}-${r.bs_month}`, r]));
  return {
    fiscal_year: fy,
    fiscal_years: fiscalYears,
    current_fiscal_year: await currentFiscalYear(),
    months: months.map((m) => {
      const run = runByMonth.get(`${m.bsYear}-${m.bsMonth}`);
      return {
        bs_year: m.bsYear,
        bs_month: m.bsMonth,
        month_name: m.monthName,
        start_date: m.startDate,
        end_date: m.endDate,
        days_in_month: m.daysInMonth,
        fiscal_year: m.fiscalYear,
        run_id: run?.id ?? null,
        run_status: run?.status ?? null,
      };
    }),
  };
}

export async function previewRun(bsYear: number, bsMonth: number) {
  const month = await requireCalendarMonth(bsYear, bsMonth);
  const eligible = await payRunRepo.findEligibleEmployees(month.startDate, month.endDate);
  const existing = await payRunRepo.findRunByPeriod(bsYear, bsMonth);
  return {
    bs_year: bsYear,
    bs_month: bsMonth,
    month_name: month.monthName,
    start_date: month.startDate,
    end_date: month.endDate,
    fiscal_year: month.fiscalYear,
    employee_count: eligible.length,
    existing_run_id: existing?.id ?? null,
  };
}

export async function createRun(bsYear: number, bsMonth: number, actorId: number) {
  const month = await requireCalendarMonth(bsYear, bsMonth);
  const existing = await payRunRepo.findRunByPeriod(bsYear, bsMonth);
  if (existing) {
    throw new AppError(`A pay run already exists for ${month.monthName} ${bsYear}`, 409, 'RUN_EXISTS', { run_id: existing.id });
  }
  const code = `RUN_${bsYear}_${String(bsMonth).padStart(2, '0')}`;
  let id: number;
  try {
    id = await payRunRepo.createRun({ code, bsYear, bsMonth, fiscalYear: month.fiscalYear, createdBy: actorId });
  } catch (err: any) {
    const dbErr = err.code ? err : err.cause;
    if (dbErr?.code === 'ER_DUP_ENTRY') throw new AppError(`A pay run already exists for ${month.monthName} ${bsYear}`, 409, 'RUN_EXISTS');
    throw err;
  }
  const eligible = await payRunRepo.findEligibleEmployees(month.startDate, month.endDate);
  const run = await payRunRepo.findRunById(id);
  return { ...run, employee_count_preview: eligible.length };
}

// ── Read ────────────────────────────────────────────────────────────────────

export async function listRuns(q: { fiscalYear?: string | null; status?: string | null; page: number; pageSize: number }) {
  const fiscalYear = q.fiscalYear || (await currentFiscalYear());
  const { items, total } = await payRunRepo.listRuns({ fiscalYear, status: q.status, page: q.page, pageSize: q.pageSize });
  return { fiscal_year: fiscalYear, page: q.page, page_size: q.pageSize, total, items };
}

export async function getRun(id: number) {
  const run = await payRunRepo.findRunById(id);
  if (!run) throw new AppError('Pay run not found', 404);
  const items = await payRunRepo.findItems(id);
  const blocking = items.filter((i) => hasBlockingWarning(i.warnings)).length;
  const sum = (k: keyof (typeof items)[number]) => items.reduce((s, i) => s + Number(i[k] || 0), 0);
  return {
    ...run,
    totals: {
      gross: run.total_gross,
      net: run.total_net,
      deductions: money(sum('pf_employee') + sum('ssf_employee') + sum('tds_amount') + sum('other_deductions')),
      pf_employee: money(sum('pf_employee')),
      pf_employer: money(sum('pf_employer')),
      ssf_employee: money(sum('ssf_employee')),
      ssf_employer: money(sum('ssf_employer')),
      tds: money(sum('tds_amount')),
    },
    blocking_warning_count: blocking,
    adjustments: await payRunRepo.listAdjustments(run.bs_year, run.bs_month),
    items,
  };
}

// ── Status machine ──────────────────────────────────────────────────────────

export async function changeStatus(id: number, action: PayRunAction, paidOn: string | null) {
  const run = await payRunRepo.findRunById(id);
  if (!run) throw new AppError('Pay run not found', 404);

  const invalid = () =>
    new AppError(`Cannot ${action.replace('_', ' ')} a run that is ${run.status}`, 409, 'INVALID_TRANSITION', { status: run.status });

  switch (action) {
    case 'calculate':
      // "Recalculate any time" while processing; first calculation from open.
      if (run.status !== 'open' && run.status !== 'processing') throw invalid();
      await calculate(id);
      break;

    case 'reopen':
      if (run.status !== 'processing') throw invalid();
      await db.transaction(async (tx) => {
        const locked = await payRunRepo.lockRunForUpdate(id, tx);
        if (locked?.status !== 'processing') throw invalid();
        await payRunRepo.deleteItemsExcept(id, [], tx);
        await payRunRepo.transitionRun(id, 'processing', 'open', { totalGross: null, totalNet: null, employeeCount: null }, tx);
      });
      break;

    case 'mark_paid':
      if (run.status !== 'processing') throw invalid();
      if (!paidOn) throw new AppError('paid_on is required to mark a run paid', 400);
      await db.transaction(async (tx) => {
        const locked = await payRunRepo.lockRunForUpdate(id, tx);
        if (locked?.status !== 'processing') throw invalid();
        const items = await payRunRepo.findItems(id, tx);
        const blocking = items.filter((i) => hasBlockingWarning(i.warnings)).length;
        if (blocking > 0) {
          throw new AppError(
            `${blocking} employee(s) have blocking warnings — fix them and recalculate before marking paid`,
            422,
            'BLOCKING_WARNINGS',
            { warning_count: blocking },
          );
        }
        await payRunRepo.transitionRun(id, 'processing', 'paid', { paidOn }, tx);

        // Tax history: filed under the AD month in which the BS period ends.
        const [adYear, adMonth] = run.end_date.split('-').map(Number);
        for (const item of items) {
          if (!item.pan_no) continue; // MISSING_PAN — paid, but no history row
          const gross = Number(item.gross_salary);
          const tds = Number(item.tds_amount);
          await employeeTaxRepo.upsertProfile(
            item.pan_no,
            adMonth,
            adYear,
            { amount: gross, tax_amount: tds, tax_perc: gross > 0 ? Math.round((tds / gross) * 10000) / 100 : 0 },
            tx,
          );
        }
      });
      break;

    case 'lock': {
      if (run.status !== 'paid') throw invalid();
      const won = await payRunRepo.transitionRun(id, 'paid', 'locked', { lockedAt: new Date() });
      if (!won) throw invalid();
      break;
    }
  }
  return payRunRepo.findRunById(id);
}

/** Synchronous calculation: one pass per eligible employee, upserted, then totals. Safe to retry. */
async function calculate(id: number) {
  const run = await payRunRepo.findRunById(id);
  const period = { startDate: run.start_date, endDate: run.end_date, daysInMonth: run.days_in_month };

  const [rates, employees] = await Promise.all([loadRates(), payRunRepo.findEligibleEmployees(period.startDate, period.endDate)]);
  const empIds = employees.map((e) => e.id);
  const [comps, unpaid, overtime, adjustments] = await Promise.all([
    payRunRepo.findCompensationsForPeriod(empIds, period.startDate, period.endDate),
    payRunRepo.findUnpaidLeaveDays(empIds, period.startDate, period.endDate),
    payRunRepo.findOvertimeForPeriod(empIds, period.startDate, period.endDate),
    payRunRepo.findAdjustmentTotals(run.bs_year, run.bs_month),
  ]);

  const rows: payRunRepo.NewItem[] = employees.map((e) => {
    const comp = comps.get(e.id) || null;
    const ot = overtime.get(e.id);
    const adj = adjustments.get(e.id) || { allowances: 0, bonus: 0, otherDeductions: 0 };
    const r = calculatePayRunItem({
      period,
      employee: {
        startDate: e.startDate,
        exitDate: e.exitDate,
        retirementScheme: e.retirementScheme,
        maritalStatus: e.maritalStatus,
        hasPan: !!e.panNo,
      },
      compensation: comp ? { salary: comp.salary, payFrequency: comp.payFrequency } : null,
      unpaidLeaveDays: unpaid.get(e.id) || 0,
      overtimePay: ot?.amount || 0,
      hasUnreconciledOvertime: !!ot?.unreconciled,
      allowances: adj.allowances,
      bonus: adj.bonus,
      otherDeductions: adj.otherDeductions,
      rates,
    });
    return {
      payRunId: id,
      empId: e.id,
      compensationId: comp?.id ?? null,
      daysInMonth: r.daysInMonth,
      paidDays: String(r.paidDays),
      unpaidLeaveDays: String(r.unpaidLeaveDays),
      baseSalary: money(r.baseSalary),
      overtimePay: money(r.overtimePay),
      allowances: money(r.allowances),
      bonus: money(r.bonus),
      leaveDeduction: money(r.leaveDeduction),
      grossSalary: money(r.grossSalary),
      pfEmployee: money(r.pfEmployee),
      pfEmployer: money(r.pfEmployer),
      ssfEmployee: money(r.ssfEmployee),
      ssfEmployer: money(r.ssfEmployer),
      tdsAmount: money(r.tdsAmount),
      otherDeductions: money(r.otherDeductions),
      netSalary: money(r.netSalary),
      warnings: r.warnings,
    };
  });

  await db.transaction(async (tx) => {
    const locked = await payRunRepo.lockRunForUpdate(id, tx);
    if (locked?.status !== 'open' && locked?.status !== 'processing') {
      throw new AppError(`Cannot calculate a run that is ${locked?.status}`, 409, 'INVALID_TRANSITION');
    }
    if (!rows.length) throw new AppError('No eligible employees in this period', 422, 'NO_EMPLOYEES');
    await payRunRepo.deleteItemsExcept(id, empIds, tx);
    await payRunRepo.upsertItems(rows, tx);
    const totals = await payRunRepo.sumItems(id, tx);
    await payRunRepo.transitionRun(
      id,
      locked.status as 'open' | 'processing',
      'processing',
      { totalGross: totals.totalGross, totalNet: totals.totalNet, employeeCount: totals.count },
      tx,
    );
  });
}

// ── Payslips ────────────────────────────────────────────────────────────────

export async function getSlips(empId: number, fiscalYear?: string | null) {
  const fy = fiscalYear || (await currentFiscalYear());
  const items = await payRunRepo.findSlips(empId, fy);
  const total = (k: keyof (typeof items)[number]) => money(items.reduce((s, i) => s + Number(i[k] || 0), 0));
  return {
    fiscal_year: fy,
    employee_id: empId,
    ytd: {
      gross: total('gross_salary'),
      net: total('net_salary'),
      tds: total('tds_amount'),
      pf: total('pf_employee'),
      ssf: total('ssf_employee'),
    },
    items: items.map((i) => ({
      ...i,
      deductions: money(Number(i.pf_employee) + Number(i.ssf_employee) + Number(i.tds_amount) + Number(i.other_deductions)),
    })),
  };
}

// ── Settings & adjustments ──────────────────────────────────────────────────

export async function getSettings() {
  const s = await payrollSettingsRepo.find();
  if (!s) throw new AppError('Payroll settings are missing — run the database migrations', 500);
  return {
    pf_employee_rate: s.pfEmployeeRate,
    pf_employer_rate: s.pfEmployerRate,
    ssf_employee_rate: s.ssfEmployeeRate,
    ssf_employer_rate: s.ssfEmployerRate,
    tax_slabs: s.taxSlabs,
    updated_at: s.updatedAt,
  };
}

export async function updateSettings(input: PayrollSettingsInput, actorId: number) {
  await payrollSettingsRepo.update(
    {
      pfEmployeeRate: input.pf_employee_rate,
      pfEmployerRate: input.pf_employer_rate,
      ssfEmployeeRate: input.ssf_employee_rate,
      ssfEmployerRate: input.ssf_employer_rate,
      taxSlabs: input.tax_slabs,
    },
    actorId,
  );
  return getSettings();
}

/** Adjustments can only change while that month's run is open (or before it exists). */
async function assertMonthEditable(bsYear: number, bsMonth: number) {
  const run = await payRunRepo.findRunByPeriod(bsYear, bsMonth);
  if (run && run.status !== 'open') {
    throw new AppError(
      `The ${bsYear}/${bsMonth} pay run is ${run.status} — reopen it to change adjustments, or add the correction to a later month`,
      409,
      'RUN_NOT_OPEN',
    );
  }
}

export async function createAdjustment(input: CreateAdjustmentInput) {
  const month = await requireCalendarMonth(input.bs_year, input.bs_month);
  await assertMonthEditable(input.bs_year, input.bs_month);
  const [adYear, adMonth] = month.endDate.split('-').map(Number);
  const id = await payRunRepo.createAdjustment({
    employeeId: input.employee_id,
    type: input.type,
    title: input.title,
    amount: input.amount,
    bsYear: input.bs_year,
    bsMonth: input.bs_month,
    adYear,
    adMonth,
    notes: input.notes,
  });
  return { id };
}

export async function deleteAdjustment(id: number) {
  const adj = await payRunRepo.findAdjustmentById(id);
  if (!adj || adj.bsYear == null || !(payRunRepo.PAY_RUN_ADJUSTMENT_TYPES as readonly string[]).includes(adj.type)) {
    throw new AppError('Adjustment not found', 404);
  }
  await assertMonthEditable(adj.bsYear, adj.bsMonth);
  await payRunRepo.deleteAdjustment(id);
}

export async function listAdjustments(bsYear: number, bsMonth: number) {
  return payRunRepo.listAdjustments(bsYear, bsMonth);
}
