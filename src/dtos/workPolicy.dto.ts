import { z } from 'zod';
import { bindAndValidate } from '../pkg/validation';

const updateSchema = z.object({
  weekly_off_days: z.array(z.number().int().min(0).max(6)),
  overtime_cap_hours: z.number().int().min(0).max(300),
  attendance_threshold_pct: z.number().int().min(1).max(100),
});

export interface WorkPolicyInput {
  weekly_off_days: number[];
  overtime_cap_hours: number;
  attendance_threshold_pct: number;
}

export interface WorkPolicyResponse {
  weekly_off_days: number[];
  overtime_cap_hours: number;
  attendance_threshold_pct: number;
}

export function toInput(body: unknown): WorkPolicyInput {
  return bindAndValidate(updateSchema, body);
}

export function toResponse(row: { weeklyOffDays: unknown; overtimeCapHours: number; attendanceThresholdPct: number }): WorkPolicyResponse {
  const days = typeof row.weeklyOffDays === 'string' ? JSON.parse(row.weeklyOffDays) : row.weeklyOffDays;
  return {
    weekly_off_days: Array.isArray(days) ? days : [],
    overtime_cap_hours: Number(row.overtimeCapHours),
    attendance_threshold_pct: Number(row.attendanceThresholdPct),
  };
}
