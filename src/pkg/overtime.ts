// Pure helpers for the Overtime & Caps report.

/**
 * Monthly overtime cap per employee. There is no company setting for it yet
 * (company_settings has no overtime_cap_hours column), so this is the
 * reference default; move it to company settings when the policy is configurable.
 */
export const OVERTIME_CAP_HOURS_PER_MONTH = 40;

type Decimal = string | number | null | undefined;

export interface OvertimeRequestLike {
  employeeId: number;
  requestType: 'planned' | 'worked' | null;
  status: 'pending' | 'approved' | 'rejected' | null;
  hours: Decimal;
  actualHours: Decimal;
}

export interface OvertimeTotals {
  /** Approved hours that count: 'worked' requests, and 'planned' ones once reconciled (their actual hours). */
  hours: number;
  /** Still waiting for a reviewer's decision. */
  pendingHours: number;
  /** Approved 'planned' requests whose date hasn't been reconciled against clocked time yet. */
  awaitingHours: number;
}

const num = (v: Decimal) => (v === null || v === undefined || v === '' ? 0 : Number(v));
const round2 = (n: number) => Math.round(n * 100) / 100;

/** Overtime hours per employee, split into counted / pending / awaiting reconciliation. */
export function sumOvertime(requests: OvertimeRequestLike[]): Map<number, OvertimeTotals> {
  const totals = new Map<number, OvertimeTotals>();
  for (const r of requests) {
    if (r.status === 'rejected') continue;
    let t = totals.get(r.employeeId);
    if (!t) {
      t = { hours: 0, pendingHours: 0, awaitingHours: 0 };
      totals.set(r.employeeId, t);
    }
    if (r.status !== 'approved') t.pendingHours += num(r.hours);
    else if (r.requestType !== 'planned') t.hours += num(r.hours);
    else if (r.actualHours !== null && r.actualHours !== undefined) t.hours += num(r.actualHours);
    else t.awaitingHours += num(r.hours);
  }
  for (const t of totals.values()) {
    t.hours = round2(t.hours);
    t.pendingHours = round2(t.pendingHours);
    t.awaitingHours = round2(t.awaitingHours);
  }
  return totals;
}

export function overCap(hours: number, cap: number): { overCapBy: number; exceeded: boolean } {
  return { overCapBy: round2(Math.max(0, hours - cap)), exceeded: hours > cap };
}
