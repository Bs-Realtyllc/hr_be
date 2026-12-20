import { db } from '../config/database';
import { workPolicy } from '../../drizzle/schema';
import type { WorkPolicyInput } from '../dtos/workPolicy.dto';

export async function get() {
  const rows = await db.select().from(workPolicy).limit(1);
  return rows[0] ?? null;
}

export async function upsert(data: WorkPolicyInput, actorId: number | null) {
  const existing = await get();
  if (existing) {
    await db.update(workPolicy).set({
      weeklyOffDays: data.weekly_off_days,
      overtimeCapHours: data.overtime_cap_hours,
      attendanceThresholdPct: data.attendance_threshold_pct,
      updatedBy: actorId,
    } as any);
  } else {
    await db.insert(workPolicy).values({
      weeklyOffDays: data.weekly_off_days,
      overtimeCapHours: data.overtime_cap_hours,
      attendanceThresholdPct: data.attendance_threshold_pct,
      updatedBy: actorId,
    } as any);
  }
  return get();
}
