import { z } from 'zod';
import { createApiDoc } from '../openapi/create-api-doc';
import { createBodySchema, updateBodySchema, progressBodySchema, goalResponseSchema, goalSummaryRowSchema } from './goal.dto';

const idParam = z.object({ id: z.number().int() });

createApiDoc({
  method: 'get',
  path: '/api/goals/summary',
  tags: ['Goals'],
  summary: 'Goal completion summary per employee',
  description: 'Every employee with at least one goal: total/completed/at-risk counts and average progress.',
  response: z.array(goalSummaryRowSchema),
  auth: true,
});

createApiDoc({
  method: 'get',
  path: '/api/goals',
  tags: ['Goals'],
  summary: 'List goals',
  description: 'Employees see only their own goals; admins/leads see all and may filter by employee_id.',
  query: z.object({
    employee_id: z.number().int().optional(),
    status: z.string().optional(),
    category: z.string().optional(),
  }),
  response: z.array(goalResponseSchema),
  auth: true,
});

createApiDoc({
  method: 'post',
  path: '/api/goals',
  tags: ['Goals'],
  summary: 'Create a goal',
  description: 'Non-privileged callers may only create goals for themselves.',
  body: createBodySchema,
  response: z.object({ id: z.number().int() }),
  successStatus: 201,
  successDescription: 'Created',
  auth: true,
  errors: { 403: 'You can only create goals for yourself' },
});

createApiDoc({
  method: 'put',
  path: '/api/goals/{id}',
  tags: ['Goals'],
  summary: 'Update a goal',
  params: idParam,
  body: updateBodySchema,
  response: z.object({ success: z.boolean() }),
  auth: true,
  errors: { 403: 'Insufficient permissions', 404: 'Not found' },
});

createApiDoc({
  method: 'put',
  path: '/api/goals/{id}/progress',
  tags: ['Goals'],
  summary: "Update a goal's current_value/status",
  params: idParam,
  body: progressBodySchema,
  response: z.object({ success: z.boolean() }),
  auth: true,
  errors: { 403: 'Insufficient permissions', 404: 'Not found' },
});

createApiDoc({
  method: 'delete',
  path: '/api/goals/{id}',
  tags: ['Goals'],
  summary: 'Delete a goal',
  params: idParam,
  response: z.object({ success: z.boolean() }),
  auth: true,
  errors: { 403: 'Insufficient permissions', 404: 'Not found' },
});
