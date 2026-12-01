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
