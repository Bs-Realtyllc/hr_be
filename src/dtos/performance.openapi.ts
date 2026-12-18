import { z } from 'zod';
import { createApiDoc } from '../openapi/create-api-doc';
import {
  createBodySchema,
  updateBodySchema,
  acknowledgeBodySchema,
  performanceResponseSchema,
  performanceTrendRowSchema,
} from './performance.dto';

const idParam = z.object({ id: z.number().int() });

createApiDoc({
  method: 'get',
  path: '/api/performance/trend/{employeeId}',
  tags: ['Performance'],
  summary: "An employee's overall rating across submitted/acknowledged review periods",
  description: 'Non-privileged callers may only view their own trend.',
  params: z.object({ employeeId: z.number().int() }),
  response: z.array(performanceTrendRowSchema),
  auth: true,
  errors: { 403: 'Insufficient permissions' },
});

createApiDoc({
  method: 'get',
  path: '/api/performance',
  tags: ['Performance'],
  summary: 'List performance reviews',
  description: 'Employees see only their own reviews; admins/leads see all and may filter by employee_id.',
  query: z.object({
    employee_id: z.number().int().optional(),
    status: z.enum(['draft', 'submitted', 'acknowledged']).optional(),
  }),
  response: z.array(performanceResponseSchema),
  auth: true,
});

createApiDoc({
  method: 'post',
  path: '/api/performance',
  tags: ['Performance'],
  summary: 'Create a performance review (draft)',
  description: 'Admin/lead only. reviewer_id is always the caller.',
  body: createBodySchema,
  response: z.object({ id: z.number().int() }),
  successStatus: 201,
  successDescription: 'Created',
  auth: true,
  roles: ['admin', 'lead'],
  errors: { 400: 'A review for this period already exists for this employee' },
});

createApiDoc({
  method: 'put',
  path: '/api/performance/{id}',
  tags: ['Performance'],
  summary: 'Update a draft review',
  description: 'Admin/lead only. Only reviews still in draft status can be edited.',
  params: idParam,
  body: updateBodySchema,
  response: z.object({ success: z.boolean() }),
  auth: true,
  roles: ['admin', 'lead'],
  errors: { 400: 'Only draft reviews can be edited', 404: 'Not found' },
});

createApiDoc({
  method: 'put',
  path: '/api/performance/{id}/submit',
  tags: ['Performance'],
  summary: 'Submit a draft review to the employee',
  description: 'Admin/lead only. Moves status from draft to submitted.',
  params: idParam,
  response: z.object({ success: z.boolean() }),
  auth: true,
  roles: ['admin', 'lead'],
});

createApiDoc({
  method: 'put',
  path: '/api/performance/{id}/acknowledge',
  tags: ['Performance'],
  summary: 'Acknowledge a submitted review',
  description: 'The reviewed employee acknowledges their own review, optionally leaving a comment. Moves status from submitted to acknowledged.',
  params: idParam,
  body: acknowledgeBodySchema,
  response: z.object({ success: z.boolean() }),
  auth: true,
});

createApiDoc({
  method: 'delete',
  path: '/api/performance/{id}',
  tags: ['Performance'],
  summary: 'Delete a performance review',
  params: idParam,
  response: z.object({ success: z.boolean() }),
  auth: true,
  roles: ['admin', 'lead'],
});
