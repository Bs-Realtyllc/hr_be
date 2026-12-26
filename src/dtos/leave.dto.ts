import { z } from 'zod';
import { bindAndValidate, optionalNullable } from '../pkg/validation';

const dateString = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'must be a date in YYYY-MM-DD format');

const createBodySchema = z
  .object({
    employee_id: z.coerce.number().int().positive(),
    leave_type: z.string().trim().min(1, 'leave_type is required'),
    start_date: dateString,
    end_date: dateString,
    half_day: z.boolean().optional(),
    reason: z.string().trim().min(1, 'reason is required'),
    notify: z.array(z.coerce.number().int().positive()).optional(),
  })
  .refine((data) => data.end_date >= data.start_date, {
    message: 'end_date cannot be before start_date',
    path: ['end_date'],
  })
  .refine((data) => !data.half_day || data.start_date === data.end_date, {
    message: 'a half day must start and end on the same date',
    path: ['half_day'],
  });

const updateBodySchema = z
  .object({
    leave_type: optionalNullable(z.string().trim().min(1, 'leave_type is required')),
    start_date: optionalNullable(dateString),
    end_date: optionalNullable(dateString),
    half_day: optionalNullable(z.boolean()),
    reason: optionalNullable(z.string().trim().min(1, 'reason is required')),
  })
  .refine(
    (data) => {
      if (data.start_date && data.end_date) return data.end_date >= data.start_date;
      return true;
    },
    { message: 'end_date cannot be before start_date', path: ['end_date'] }
  );

export interface LeaveCreateInput {
  employee_id: number;
  leave_type: string;
  start_date: string;
  end_date: string;
  half_day?: boolean;
  reason: string;
  notify?: number[];
}

export interface LeaveUpdateInput {
  leave_type?: string | null;
  start_date?: string | null;
  end_date?: string | null;
  half_day?: boolean | null;
  reason?: string | null;
}

export interface LeaveResponse {
  id: number;
  employee_id: number;
  employee_name?: string;
  designation?: string | null;
  department?: string | null;
  leave_type: string;
  start_date: string;
  end_date: string;
  half_day: boolean;
  /** Set on approval: days not covered by the balance, deducted from salary. */
  unpaid_days: number;
  reason: string | null;
  status: string;
  reviewer_name?: string | null;
  reviewed_at: Date | null;
  created_at: Date;
}

export function toCreateInput(body: unknown): LeaveCreateInput {
  return bindAndValidate(createBodySchema, body);
}

export function toUpdateInput(body: unknown): LeaveUpdateInput {
  return bindAndValidate(updateBodySchema, body);
}

export function toResponse(leave: Record<string, any> | null): LeaveResponse | null {
  if (!leave) return null;
  return {
    id: leave.id,
    employee_id: leave.employee_id,
    employee_name: leave.employee_name,
    designation: leave.designation,
    department: leave.department,
    leave_type: leave.leave_type,
    start_date: leave.start_date,
    end_date: leave.end_date,
    half_day: Boolean(leave.half_day),
    unpaid_days: Number(leave.unpaid_days ?? 0),
    reason: leave.reason,
    status: leave.status,
    reviewer_name: leave.reviewer_name,
    reviewed_at: leave.reviewed_at,
    created_at: leave.created_at,
  };
}

export function toResponseList(leaves: Record<string, any>[]): LeaveResponse[] {
  return leaves.map((l) => toResponse(l) as LeaveResponse);
}
