import '../openapi/zod-extend';
import { z } from 'zod';
import { bindAndValidate, optionalNullable } from '../pkg/validation';

const FEEDBACK_TYPES = ['praise', 'constructive', 'peer', 'manager'] as const;
const VISIBILITIES = ['public', 'private'] as const;

export const createBodySchema = z
  .object({
    from_employee_id: z.coerce.number().int().positive().openapi({ description: 'Always the authenticated caller — ignored if sent in the body.' }),
    to_employee_id: z.coerce.number().int().positive().openapi({ description: 'Cannot be the caller themself.' }),
    feedback_type: z.enum(FEEDBACK_TYPES).openapi({ description: "Defaults to 'praise'." }),
    visibility: z.enum(VISIBILITIES).openapi({ description: "Defaults to 'public'." }),
    message: z.string().trim().min(1, 'Message is required'),
    project_id: optionalNullable(z.coerce.number().int().positive()),
  })
  .openapi('FeedbackCreateRequest');

export const feedbackResponseSchema = z
  .object({
    id: z.number().int(),
    from_employee_id: z.number().int(),
    from_name: z.string(),
    from_designation: z.string().nullable(),
    to_employee_id: z.number().int(),
    to_name: z.string(),
    to_designation: z.string().nullable(),
    feedback_type: z.enum(FEEDBACK_TYPES),
    visibility: z.enum(VISIBILITIES),
    message: z.string(),
    project_id: z.number().int().nullable(),
    project_name: z.string().nullable(),
    created_at: z.string().datetime(),
  })
  .openapi('Feedback');

export const feedbackSummaryRowSchema = z
  .object({
    employee_id: z.number().int(),
    employee_name: z.string(),
    total_received: z.number().int(),
    praise_count: z.number().int(),
    constructive_count: z.number().int(),
  })
  .openapi('FeedbackSummaryRow');

export interface FeedbackCreateInput {
  from_employee_id: number;
  to_employee_id: number;
  feedback_type: (typeof FEEDBACK_TYPES)[number];
  visibility: (typeof VISIBILITIES)[number];
  message: string;
  project_id: number | null;
}

export function toCreateInput(body: unknown, fromEmployeeId: number): FeedbackCreateInput {
  const b = body as Record<string, any>;
  const parsed = bindAndValidate(createBodySchema, {
    from_employee_id: fromEmployeeId,
    to_employee_id: b?.to_employee_id,
    feedback_type: b?.feedback_type || 'praise',
    visibility: b?.visibility || 'public',
    message: b?.message,
    project_id: b?.project_id || null,
  });
  return { ...parsed, project_id: parsed.project_id ?? null };
}
