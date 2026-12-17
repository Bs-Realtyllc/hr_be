import '../openapi/zod-extend';
import { z } from 'zod';
import { bindAndValidate } from '../pkg/validation';
import type { WorkPolicy } from '../repositories/workPolicy.repository';

const day = z.coerce.number().int().min(0).max(6);

export const saveBodySchema = z
  .object({
    weekly_off_days: z
      .array(day, { error: 'weekly_off_days must be a list of day numbers' })
      .max(6, 'At least one day of the week must be a working day')
      .openapi({ example: [6], description: 'Weekly days off as JS day numbers: 0 = Sunday … 6 = Saturday. Empty means no weekly day off.' }),
    overtime_cap_hours: z.coerce
      .number({ error: 'Overtime cap must be a number' })
      .int('Overtime cap must be a whole number of hours')
      .min(0, 'Overtime cap cannot be negative')
      .max(300, 'Overtime cap cannot be more than 300 hours')
      .openapi({ example: 40 }),
    attendance_threshold_pct: z.coerce
      .number({ error: 'Attendance threshold must be a number' })
      .int('Attendance threshold must be a whole percentage')
      .min(1, 'Attendance threshold must be at least 1%')
      .max(100, 'Attendance threshold cannot be more than 100%')
      .optional()
      .openapi({ example: 85, description: 'Attendance below this % is flagged in the Attendance Summary report. Left out: unchanged.' }),
  })
  .openapi('WorkPolicySaveInput');

export const workPolicyResponseSchema = z
  .object({
    weekly_off_days: z.array(z.number().int()).openapi({ example: [6] }),
    overtime_cap_hours: z.number().int().openapi({ example: 40 }),
    attendance_threshold_pct: z.number().int().openapi({ example: 85 }),
  })
  .openapi('WorkPolicy', { description: 'Weekly days off (0 = Sunday … 6 = Saturday), the monthly overtime cap per employee, and the attendance % below which the attendance report flags someone.' });

/** The threshold is optional: when it's left out, the service keeps the saved one. */
export type WorkPolicySaveInput = Omit<WorkPolicy, 'attendanceThresholdPct'> & { attendanceThresholdPct?: number };

export function toSaveInput(body: unknown): WorkPolicySaveInput {
  const b = body as Record<string, unknown>;
  const parsed = bindAndValidate(saveBodySchema, {
    weekly_off_days: b?.weekly_off_days,
    overtime_cap_hours: b?.overtime_cap_hours,
    attendance_threshold_pct: b?.attendance_threshold_pct,
  });
  return {
    weeklyOffDays: [...new Set(parsed.weekly_off_days)].sort((a, c) => a - c),
    overtimeCapHours: parsed.overtime_cap_hours,
    attendanceThresholdPct: parsed.attendance_threshold_pct,
  };
}

export function toResponse(policy: WorkPolicy) {
  return {
    weekly_off_days: policy.weeklyOffDays,
    overtime_cap_hours: policy.overtimeCapHours,
    attendance_threshold_pct: policy.attendanceThresholdPct,
  };
}
