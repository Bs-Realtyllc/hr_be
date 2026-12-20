import { eq, asc } from 'drizzle-orm';
import { db } from '../config/database';
import { leaveTypes } from '../../drizzle/schema';
import type { LeaveTypeInput } from '../dtos/leaveType.dto';

const cols = {
  key: leaveTypes.key,
  name: leaveTypes.name,
  accrual: leaveTypes.accrual,
  days: leaveTypes.days,
  carry_over: leaveTypes.carryOver,
  carry_over_limit: leaveTypes.carryOverLimit,
  paid: leaveTypes.paid,
  applies_to: leaveTypes.appliesTo,
  active: leaveTypes.active,
  sort_order: leaveTypes.sortOrder,
};

export async function findAll() {
  return db.select(cols).from(leaveTypes).orderBy(asc(leaveTypes.sortOrder), asc(leaveTypes.name));
}

export async function findActive() {
  return db.select(cols).from(leaveTypes)
    .where(eq(leaveTypes.active, true))
    .orderBy(asc(leaveTypes.sortOrder), asc(leaveTypes.name));
}

export async function findByKey(key: string) {
  const rows = await db.select(cols).from(leaveTypes).where(eq(leaveTypes.key, key)).limit(1);
  return rows[0] ?? null;
}

function slugify(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
}

export async function create(data: LeaveTypeInput) {
  const existing = await findAll();
  const baseKey = slugify(data.name);
  let key = baseKey;
  const keys = new Set(existing.map((r) => r.key));
  let n = 2;
  while (keys.has(key)) {
    key = `${baseKey}_${n++}`;
  }
  const sortOrder = existing.length;
  await db.insert(leaveTypes).values({
    key,
    name: data.name,
    accrual: data.accrual,
    days: String(data.days),
    carryOver: data.carry_over,
    carryOverLimit: data.carry_over_limit != null ? String(data.carry_over_limit) : null,
    paid: data.paid,
    appliesTo: data.applies_to,
    active: data.active,
    sortOrder,
  } as any);
  return key;
}

export async function update(key: string, data: LeaveTypeInput) {
  await db.update(leaveTypes).set({
    name: data.name,
    accrual: data.accrual,
    days: String(data.days),
    carryOver: data.carry_over,
    carryOverLimit: data.carry_over_limit != null ? String(data.carry_over_limit) : null,
    paid: data.paid,
    appliesTo: data.applies_to,
    active: data.active,
  } as any).where(eq(leaveTypes.key, key));
}
