import '../openapi/zod-extend';
import { z } from 'zod';
import { bindAndValidate } from '../pkg/validation';

const EXIT_TYPES = ['resignation', 'termination', 'end_of_contract', 'non_renewal'] as const;
const TASK_STATUSES = ['pending', 'completed', 'not_applicable'] as const;
const TASK_CATEGORIES = ['hr', 'it', 'finance', 'manager'] as const;
export const OFFBOARDING_STATUSES = ['in_progress', 'completed', 'cancelled'] as const;

const dateString = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'must be a date in YYYY-MM-DD format');

export const initiateBodySchema = z
  .object({
    employee_id: z.coerce.number().int().positive(),
    exit_type: z.enum(EXIT_TYPES),
    reason: z.string().trim().min(1).optional(),
    notice_date: dateString,
    last_working_day: dateString,
  })
  .refine((data) => data.last_working_day >= data.notice_date, {
    message: 'last_working_day cannot be before notice_date',
    path: ['last_working_day'],
  })
  .openapi('OffboardingInitiateRequest');

export const updateTaskBodySchema = z
  .object({
    status: z.enum(TASK_STATUSES),
    notes: z.string().trim().optional(),
  })
  .openapi('OffboardingTaskUpdateRequest');

export const offboardingTaskSchema = z
  .object({
    id: z.number().int(),
    offboarding_id: z.number().int(),
    category: z.enum(TASK_CATEGORIES),
    title: z.string(),
    status: z.enum(TASK_STATUSES),
    notes: z.string().nullable(),
    completed_by: z.number().int().nullable(),
    completed_at: z.string().datetime().nullable(),
    created_at: z.string().datetime(),
    updated_at: z.string().datetime(),
    created_by: z.number().int().nullable(),
    updated_by: z.number().int().nullable(),
  })
  .openapi('OffboardingTask');

export const offboardingResponseSchema = z
  .object({
    id: z.number().int(),
    emp_id: z.number().int(),
    exit_type: z.enum(EXIT_TYPES),
    reason: z.string().nullable(),
    notice_date: z.string(),
    last_working_day: z.string(),
    status: z.enum(OFFBOARDING_STATUSES),
    previous_status: z.string().nullable().openapi({ description: 'Status immediately before cancellation, kept for audit purposes.' }),
    relieving_letter_path: z.string().nullable(),
    completed_at: z.string().datetime().nullable(),
    cancelled_at: z.string().datetime().nullable(),
    created_at: z.string().datetime(),
    updated_at: z.string().datetime(),
    created_by: z.number().int().nullable(),
    updated_by: z.number().int().nullable(),
  })
  .openapi('Offboarding');

export const offboardingWithTasksResponseSchema = offboardingResponseSchema.extend({
  tasks: z.array(offboardingTaskSchema),
}).openapi('OffboardingWithTasks');

export interface OffboardingInitiateInput {
  employeeId: number;
  exitType: (typeof EXIT_TYPES)[number];
  reason?: string;
  noticeDate: string;
  lastWorkingDay: string;
}

export interface OffboardingTaskUpdateInput {
  status: (typeof TASK_STATUSES)[number];
  notes?: string;
}

export function toInitiateInput(body: unknown): OffboardingInitiateInput {
  const parsed = bindAndValidate(initiateBodySchema, body);
  return {
    employeeId: parsed.employee_id,
    exitType: parsed.exit_type,
    reason: parsed.reason,
    noticeDate: parsed.notice_date,
    lastWorkingDay: parsed.last_working_day,
  };
}

export function toTaskUpdateInput(body: unknown): OffboardingTaskUpdateInput {
  return bindAndValidate(updateTaskBodySchema, body);
}
