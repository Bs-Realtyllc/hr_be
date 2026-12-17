import '../openapi/zod-extend';
import { z } from 'zod';
import { bindAndValidate, optionalNullable } from '../pkg/validation';

const ratingSchema = optionalNullable(z.coerce.number().min(0).max(5));
const categoryRatingsSchema = z.record(z.string(), z.coerce.number()).default({}).openapi({
  description: 'Arbitrary category name → rating (0-5), e.g. { "communication": 4, "ownership": 5 }.',
});

export const createBodySchema = z
  .object({
    employee_id: z.coerce.number().int().positive(),
    reviewer_id: z.coerce.number().int().positive().openapi({ description: 'Always the authenticated caller — ignored if sent in the body.' }),
    review_period: z.string().trim().min(1, 'review_period is required').openapi({ example: '2026-Q4' }),
    overall_rating: ratingSchema,
    category_ratings: categoryRatingsSchema,
    strengths: optionalNullable(z.string()),
    improvements: optionalNullable(z.string()),
    manager_comments: optionalNullable(z.string()),
  })
  .openapi('PerformanceCreateRequest');

export interface PerformanceCreateInput {
  employee_id: number;
  reviewer_id: number;
  review_period: string;
  overall_rating: number | null;
  category_ratings: Record<string, number>;
  strengths: string | null;
  improvements: string | null;
  manager_comments: string | null;
}

export function toCreateInput(body: unknown, reviewerId: number): PerformanceCreateInput {
  const b = body as Record<string, any>;
  const parsed = bindAndValidate(createBodySchema, {
    employee_id: b?.employee_id,
    reviewer_id: reviewerId,
    review_period: b?.review_period,
    overall_rating: b?.overall_rating ?? null,
    category_ratings: b?.category_ratings || {},
    strengths: b?.strengths || null,
    improvements: b?.improvements || null,
    manager_comments: b?.manager_comments || null,
  });
  return {
    employee_id: parsed.employee_id,
    reviewer_id: parsed.reviewer_id,
    review_period: parsed.review_period,
    overall_rating: parsed.overall_rating ?? null,
    category_ratings: parsed.category_ratings,
    strengths: parsed.strengths ?? null,
    improvements: parsed.improvements ?? null,
    manager_comments: parsed.manager_comments ?? null,
  };
}

export const updateBodySchema = z
  .object({
    overall_rating: ratingSchema,
    category_ratings: categoryRatingsSchema,
    strengths: optionalNullable(z.string()),
    improvements: optionalNullable(z.string()),
    manager_comments: optionalNullable(z.string()),
  })
  .openapi('PerformanceUpdateRequest', { description: 'Only editable while the review is still in draft status.' });

export interface PerformanceUpdateInput {
  overall_rating: number | null;
  category_ratings: Record<string, number>;
  strengths: string | null;
  improvements: string | null;
  manager_comments: string | null;
}

export function toUpdateInput(body: unknown): PerformanceUpdateInput {
  const b = body as Record<string, any>;
  const parsed = bindAndValidate(updateBodySchema, {
    overall_rating: b?.overall_rating ?? null,
    category_ratings: b?.category_ratings || {},
    strengths: b?.strengths || null,
    improvements: b?.improvements || null,
    manager_comments: b?.manager_comments || null,
  });
  return {
    overall_rating: parsed.overall_rating ?? null,
    category_ratings: parsed.category_ratings,
    strengths: parsed.strengths ?? null,
    improvements: parsed.improvements ?? null,
    manager_comments: parsed.manager_comments ?? null,
  };
}

export const acknowledgeBodySchema = z
  .object({ employee_comments: z.string().optional() })
  .openapi('PerformanceAcknowledgeRequest');

export const performanceResponseSchema = z
  .object({
    id: z.number().int(),
    employee_id: z.number().int(),
    employee_name: z.string(),
    designation: z.string().nullable(),
    department: z.string().nullable(),
    reviewer_id: z.number().int(),
    reviewer_name: z.string().nullable(),
    review_period: z.string().openapi({ example: '2026-Q4' }),
    overall_rating: z.coerce.number().nullable(),
    category_ratings: z.record(z.string(), z.number()),
    strengths: z.string().nullable(),
    improvements: z.string().nullable(),
    manager_comments: z.string().nullable(),
    employee_comments: z.string().nullable(),
    status: z.enum(['draft', 'submitted', 'acknowledged']),
    submitted_at: z.string().datetime().nullable(),
    acknowledged_at: z.string().datetime().nullable(),
    created_at: z.string().datetime(),
    updated_at: z.string().datetime(),
    updated_by: z.number().int().nullable(),
  })
  .openapi('PerformanceReview');

export const performanceTrendRowSchema = z
  .object({
    review_period: z.string(),
    overall_rating: z.coerce.number().nullable(),
  })
  .openapi('PerformanceTrendRow');

// ─────────────────────────────────────────────
//  Growth (Module 3) DTOs
// ─────────────────────────────────────────────

const selfAssessBodySchema = z.object({
  self_ratings: z.record(z.string(), z.coerce.number().min(0).max(5)).default({}),
  self_strengths: optionalNullable(z.string()),
  self_improvements: optionalNullable(z.string()),
});

export interface SelfAssessInput {
  self_ratings: Record<string, number>;
  self_strengths: string | null;
  self_improvements: string | null;
}

export function toSelfAssessInput(body: unknown): SelfAssessInput {
  const b = body as Record<string, any>;
  const parsed = bindAndValidate(selfAssessBodySchema, {
    self_ratings: b?.self_ratings || {},
    self_strengths: b?.self_strengths || null,
    self_improvements: b?.self_improvements || null,
  });
  return {
    self_ratings: parsed.self_ratings,
    self_strengths: parsed.self_strengths ?? null,
    self_improvements: parsed.self_improvements ?? null,
  };
}

const cycleCreateBodySchema = z.object({
  name: z.string().trim().min(1, 'name is required'),
  period_label: z.string().trim().min(1, 'period_label is required'),
  due_date: z.string().trim().min(1, 'due_date is required'),
  employee_ids: z.array(z.coerce.number().int().positive()).default([]),
});

export interface CycleCreateInput {
  name: string;
  period_label: string;
  due_date: string;
  employee_ids: number[];
}

export function toCycleCreateInput(body: unknown): CycleCreateInput {
  const b = body as Record<string, any>;
  const parsed = bindAndValidate(cycleCreateBodySchema, {
    name: b?.name,
    period_label: b?.period_label,
    due_date: b?.due_date,
    employee_ids: b?.employee_ids || [],
  });
  return {
    name: parsed.name,
    period_label: parsed.period_label,
    due_date: parsed.due_date,
    employee_ids: parsed.employee_ids,
  };
}

const cycleUpdateBodySchema = z.object({
  name: optionalNullable(z.string().trim().min(1)),
  period_label: optionalNullable(z.string().trim()),
  due_date: optionalNullable(z.string().trim()),
  status: optionalNullable(z.enum(['active', 'completed', 'cancelled'])),
});

export interface CycleUpdateInput {
  name?: string | null;
  period_label?: string | null;
  due_date?: string | null;
  status?: 'active' | 'completed' | 'cancelled' | null;
}

export function toCycleUpdateInput(body: unknown): CycleUpdateInput {
  const b = body as Record<string, any>;
  const parsed = bindAndValidate(cycleUpdateBodySchema, {
    name: b?.name ?? null,
    period_label: b?.period_label ?? null,
    due_date: b?.due_date ?? null,
    status: b?.status ?? null,
  });
  return {
    name: parsed.name ?? undefined,
    period_label: parsed.period_label ?? undefined,
    due_date: parsed.due_date ?? undefined,
    status: (parsed.status ?? undefined) as CycleUpdateInput['status'],
  };
}
