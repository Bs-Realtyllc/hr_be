import '../openapi/zod-extend';
import { z } from 'zod';
import { bindAndValidate, optionalNullable } from '../pkg/validation';

const LEAVE_TYPES = ['sick', 'bereavement', 'maternity', 'paternity'] as const;

const dateString = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'must be a date in YYYY-MM-DD format');

export const createBodySchema = z
  .object({
    employee_id: z.coerce.number().int().positive().openapi({ example: 12 }),
    leave_type: z.enum(LEAVE_TYPES),
    start_date: dateString.openapi({ example: '2026-12-24' }),
    end_date: dateString.openapi({ example: '2026-12-26' }),
    reason: z.string().trim().min(1, 'reason is required'),
    notify: z
      .array(z.coerce.number().int().positive())
      .optional()
      .openapi({ description: 'Employee ids to email leave_request_submitted to, in addition to every lead.' }),
  })
  .refine((data) => data.end_date >= data.start_date, {
    message: 'end_date cannot be before start_date',
    path: ['end_date'],
  })
  .openapi('LeaveCreateRequest');

export const updateBodySchema = z
  .object({
    leave_type: optionalNullable(z.enum(LEAVE_TYPES)),
    start_date: optionalNullable(dateString),
    end_date: optionalNullable(dateString),
    reason: optionalNullable(z.string().trim().min(1, 'reason is required')),
  })
  .refine(
    (data) => {
      if (data.start_date && data.end_date) return data.end_date >= data.start_date;
      return true;
    },
    { message: 'end_date cannot be before start_date', path: ['end_date'] }
  )
  .openapi('LeaveUpdateRequest');

export const leaveResponseSchema = z
  .object({
    id: z.number().int(),
    employee_id: z.number().int(),
    employee_name: z.string().optional(),
    designation: z.string().nullable().optional(),
    department: z.string().nullable().optional(),
    leave_type: z.string(),
    start_date: z.string(),
    end_date: z.string(),
    reason: z.string().nullable(),
    status: z.enum(['pending', 'approved', 'rejected']),
    reviewer_name: z.string().nullable().optional(),
    reviewed_at: z.string().datetime().nullable(),
    created_at: z.string().datetime(),
  })
  .openapi('LeaveResponse');

export const leaveBalanceSchema = z
  .object({
    leave_type: z.enum(LEAVE_TYPES),
    total: z.number().int(),
    taken: z.number().int(),
    remaining: z.number().int(),
    year: z.number().int(),
  })
  .openapi('LeaveBalance');

export const leaveReportRowSchema = z
  .object({
    employee_id: z.number().int().openapi({ example: 7 }),
    employee_name: z.string().openapi({ example: 'Sita Sharma' }),
    total_leaves: z
      .number()
      .openapi({ description: 'Total allocated leave days for the current year, summed across leave types.', example: 105 }),
    taken_previous_month: z
      .number()
      .int()
      .openapi({ description: 'Approved leave days that fall in the previous calendar month.', example: 2 }),
    taken_this_month: z
      .number()
      .int()
      .openapi({ description: 'Approved leave days that fall in the current calendar month.', example: 1 }),
    remaining_leaves: z
      .number()
      .openapi({ description: 'total_leaves minus total taken for the current year.', example: 98 }),
  })
  .openapi('LeaveReportRow');

export const outTodaySchema = z
  .object({
    name: z.string(),
    designation: z.string(),
    profile_picture: z.string().nullable(),
    leave_type: z.string(),
    end_date: z.string(),
  })
  .openapi('LeaveOutToday');

export const outWeekSchema = z
  .object({
    name: z.string(),
    designation: z.string(),
    leave_type: z.string(),
    start_date: z.string(),
    end_date: z.string(),
  })
  .openapi('LeaveOutWeek');

export interface LeaveCreateInput {
  employee_id: number;
  leave_type: (typeof LEAVE_TYPES)[number];
  start_date: string;
  end_date: string;
  reason: string;
  notify?: number[];
}

export interface LeaveUpdateInput {
  leave_type?: (typeof LEAVE_TYPES)[number] | null;
  start_date?: string | null;
  end_date?: string | null;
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
