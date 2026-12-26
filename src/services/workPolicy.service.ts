import * as workPolicyRepo from '../repositories/workPolicy.repository';
import type { WorkPolicyInput } from '../dtos/workPolicy.dto';
import { DEFAULT_ATTENDANCE_THRESHOLD_PCT } from '../dtos/analytics.dto';
import { DEFAULT_WEEKLY_OFF_DAYS } from '../pkg/attendance';
import { DEFAULT_OVERTIME_CAP_HOURS } from '../pkg/overtime';

/** Settings → Work Week, or the defaults the attendance pages and reports use when nothing is saved. */
export async function get() {
  const row = await workPolicyRepo.get();
  return row ?? {
    weeklyOffDays: [...DEFAULT_WEEKLY_OFF_DAYS],
    overtimeCapHours: DEFAULT_OVERTIME_CAP_HOURS,
    attendanceThresholdPct: DEFAULT_ATTENDANCE_THRESHOLD_PCT,
  };
}

export async function update(data: WorkPolicyInput, actorId: number | null) {
  await workPolicyRepo.upsert(data, actorId);
  return get();
}
