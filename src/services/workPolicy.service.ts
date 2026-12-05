import * as workPolicyRepo from '../repositories/workPolicy.repository';
import type { WorkPolicy } from '../repositories/workPolicy.repository';

export async function get() {
  return workPolicyRepo.find();
}

export async function save(policy: WorkPolicy, actorId: number | null) {
  await workPolicyRepo.save(policy, actorId);
}
