import * as leaveTypeRepo from '../repositories/leaveType.repository';
import type { LeaveTypeFields, LeaveTypeRow } from '../repositories/leaveType.repository';
import { leaveTypeKey } from '../pkg/leaveTypes';
import AppError from '../pkg/AppError';

export async function list(includeInactive: boolean) {
  return leaveTypeRepo.findAll({ includeInactive });
}

async function assertNameFree(name: string, exceptKey?: string) {
  const all = await leaveTypeRepo.findAll({ includeInactive: true });
  const clash = all.find((t) => t.key !== exceptKey && t.name.trim().toLowerCase() === name.trim().toLowerCase());
  if (clash) throw new AppError(`There is already a leave type called "${clash.name}"${clash.active ? '' : ' (deactivated — turn it back on instead)'}`, 409);
}

export async function create(fields: LeaveTypeFields, actorId: number | null): Promise<LeaveTypeRow> {
  await assertNameFree(fields.name);
  const base = leaveTypeKey(fields.name);
  let key = base;
  for (let n = 2; await leaveTypeRepo.findByKey(key); n++) key = `${base}_${n}`;
  await leaveTypeRepo.create(key, fields, actorId);
  return (await leaveTypeRepo.findByKey(key))!;
}

export async function update(key: string, fields: LeaveTypeFields, actorId: number | null): Promise<LeaveTypeRow> {
  if (!(await leaveTypeRepo.findByKey(key))) throw new AppError('No such leave type', 404);
  await assertNameFree(fields.name, key);
  await leaveTypeRepo.update(key, fields, new Date().getFullYear(), actorId);
  return (await leaveTypeRepo.findByKey(key))!;
}

/** The type a leave request may use: it must exist and be active. */
/** The type behind a leave request, active or not; null if it no longer exists. */
export async function findType(key: string): Promise<LeaveTypeRow | null> {
  return leaveTypeRepo.findByKey(key);
}

export async function requireActive(key: string): Promise<LeaveTypeRow> {
  const type = await leaveTypeRepo.findByKey(key);
  if (!type || !type.active) throw new AppError(`"${key}" is not an available leave type`, 400);
  return type;
}
