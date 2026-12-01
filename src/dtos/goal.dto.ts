import '../openapi/zod-extend';
import { z } from 'zod';
import { bindAndValidate, optionalNullable } from '../pkg/validation';

const CATEGORIES = ['individual', 'team', 'company'] as const;
const STATUSES = ['not_started', 'in_progress', 'at_risk', 'completed', 'missed'] as const;

const dateString = optionalNullable(z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'must be a date in YYYY-MM-DD format'));

export const createBodySchema = z
  .object({
    employee_id: z.coerce.number().int().positive(),
    title: z.string().trim().min(1, 'title is required'),
    description: optionalNullable(z.string()),
    category: optionalNullable(z.enum(CATEGORIES)).openapi({ description: "Defaults to 'individual'." }),
    metric_unit: optionalNullable(z.string().trim().min(1)).openapi({ description: "Defaults to '%'." }),
    target_value: optionalNullable(z.coerce.number()).openapi({ description: 'Defaults to 100.' }),
    current_value: optionalNullable(z.coerce.number()).openapi({ description: 'Defaults to 0.' }),
    weight: optionalNullable(z.coerce.number()).openapi({ description: 'Defaults to 3.' }),
    status: optionalNullable(z.enum(STATUSES)).openapi({ description: "Defaults to 'not_started'." }),
    start_date: dateString,
    due_date: dateString,
  })
  .openapi('GoalCreateRequest');

export interface GoalCreateInput {
  employee_id: number;
  title: string;
  description: string | null;
  category: (typeof CATEGORIES)[number];
  metric_unit: string;
  target_value: number;
  current_value: number;
  weight: number;
  status: (typeof STATUSES)[number];
  start_date: string | null;
  due_date: string | null;
  created_by: number | null;
}

export function toCreateInput(body: unknown, createdBy: number | null): GoalCreateInput {
  const parsed = bindAndValidate(createBodySchema, body);
  return {
    employee_id: parsed.employee_id,
    title: parsed.title,
    description: parsed.description ?? null,
    category: parsed.category || 'individual',
    metric_unit: parsed.metric_unit || '%',
    target_value: parsed.target_value ?? 100,
    current_value: parsed.current_value ?? 0,
    weight: parsed.weight ?? 3,
    status: parsed.status || 'not_started',
    start_date: parsed.start_date ?? null,
    due_date: parsed.due_date ?? null,
    created_by: createdBy,
  };
}

export const updateBodySchema = z
  .object({
    title: z.string().trim().min(1, 'title is required'),
    description: optionalNullable(z.string()),
    category: optionalNullable(z.enum(CATEGORIES)),
    metric_unit: optionalNullable(z.string().trim().min(1)),
    target_value: optionalNullable(z.coerce.number()),
    weight: optionalNullable(z.coerce.number()),
    start_date: dateString,
    due_date: dateString,
  })
  .openapi('GoalUpdateRequest');

export interface GoalUpdateInput {
  title: string;
  description: string | null;
  category: (typeof CATEGORIES)[number];
  metric_unit: string;
  target_value: number;
  weight: number;
  start_date: string | null;
  due_date: string | null;
}

export function toUpdateInput(body: unknown): GoalUpdateInput {
  const parsed = bindAndValidate(updateBodySchema, body);
  return {
    title: parsed.title,
    description: parsed.description ?? null,
    category: parsed.category || 'individual',
    metric_unit: parsed.metric_unit || '%',
    target_value: parsed.target_value ?? 100,
    weight: parsed.weight ?? 3,
    start_date: parsed.start_date ?? null,
    due_date: parsed.due_date ?? null,
  };
}

export const progressBodySchema = z
  .object({
    current_value: optionalNullable(z.coerce.number()).openapi({ description: 'Defaults to 0.' }),
    status: optionalNullable(z.enum(STATUSES)).openapi({ description: "Defaults to 'in_progress'." }),
  })
  .openapi('GoalProgressRequest');

export const goalResponseSchema = z
  .object({
    id: z.number().int(),
    employee_id: z.number().int(),
    employee_name: z.string(),
    designation: z.string().nullable(),
    department: z.string().nullable(),
    title: z.string(),
    description: z.string().nullable(),
    category: z.enum(CATEGORIES),
    metric_unit: z.string(),
    target_value: z.number(),
    current_value: z.number(),
    weight: z.number(),
    status: z.enum(STATUSES),
    start_date: z.string().nullable(),
    due_date: z.string().nullable(),
    created_by: z.number().int().nullable(),
    created_by_name: z.string().nullable(),
    updated_by: z.number().int().nullable(),
    created_at: z.string().datetime(),
    updated_at: z.string().datetime(),
  })
  .openapi('Goal');

export const goalSummaryRowSchema = z
  .object({
    employee_id: z.number().int(),
    employee_name: z.string(),
    total_goals: z.number().int(),
    completed_goals: z.number().int(),
    at_risk_goals: z.number().int(),
    avg_progress: z.number().nullable().openapi({ description: 'Mean of (current_value / target_value * 100) across the employee\'s goals, capped at 100 each.' }),
  })
  .openapi('GoalSummaryRow');

export interface GoalProgressInput {
  current_value: number;
  status: (typeof STATUSES)[number];
}

export function toProgressInput(body: unknown): GoalProgressInput {
  const parsed = bindAndValidate(progressBodySchema, body);
  return {
    current_value: parsed.current_value ?? 0,
    status: parsed.status || 'in_progress',
  };
}
