import * as leavePolicyRepo from '../repositories/leavePolicy.repository';
import type { LeaveAllotment } from '../repositories/leavePolicy.repository';

export async function get() {
  return leavePolicyRepo.findAll();
}

/** Saves the policy and updates this year's balances to match (days taken are kept). */
export async function save(allotment: LeaveAllotment, actorId: number | null) {
  const year = new Date().getFullYear();
  await leavePolicyRepo.save(allotment, year, actorId);
}
