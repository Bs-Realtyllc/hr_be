import { eq } from 'drizzle-orm';
import { db } from '../config/database';
import { companySettings } from '../../drizzle/schema';
import { DEFAULT_WEEKLY_OFF_DAYS, parseWeeklyOffDays } from '../pkg/attendance';
import { DEFAULT_OVERTIME_CAP_HOURS } from '../pkg/overtime';
import { DEFAULT_ATTENDANCE_THRESHOLD_PCT } from '../dtos/analytics.dto';

export interface WorkPolicy {
  /** JS day numbers that are the weekly day off, ascending: 0 = Sunday … 6 = Saturday. */
  weeklyOffDays: number[];
  overtimeCapHours: number;
  /** Attendance below this % is flagged in the Attendance Summary report. */
  attendanceThresholdPct: number;
}

// Lives on the company_settings singleton row (migration 0002 guarantees it exists),
// but only these columns are read and written here — PUT /company never touches them.
export async function find(): Promise<WorkPolicy> {
  const [row] = await db
    .select({
      weeklyOffDays: companySettings.weeklyOffDays,
      overtimeCapHours: companySettings.overtimeCapHours,
      attendanceThresholdPct: companySettings.attendanceThresholdPct,
    })
    .from(companySettings)
    .orderBy(companySettings.id)
    .limit(1);
  return {
    weeklyOffDays: row ? parseWeeklyOffDays(row.weeklyOffDays) : [...DEFAULT_WEEKLY_OFF_DAYS],
    overtimeCapHours: row?.overtimeCapHours ?? DEFAULT_OVERTIME_CAP_HOURS,
    attendanceThresholdPct: row?.attendanceThresholdPct ?? DEFAULT_ATTENDANCE_THRESHOLD_PCT,
  };
}

export async function save(policy: WorkPolicy, actorId: number | null) {
  await db.transaction(async (tx) => {
    const [row] = await tx
      .select({ id: companySettings.id })
      .from(companySettings)
      .orderBy(companySettings.id)
      .limit(1)
      .for('update');

    await tx
      .update(companySettings)
      .set({
        weeklyOffDays: policy.weeklyOffDays.join(','),
        overtimeCapHours: policy.overtimeCapHours,
        attendanceThresholdPct: policy.attendanceThresholdPct,
        updatedBy: actorId,
      })
      .where(eq(companySettings.id, row.id));
  });
}
