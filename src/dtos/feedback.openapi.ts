import { z } from 'zod';
import { createApiDoc } from '../openapi/create-api-doc';
import { createBodySchema, feedbackResponseSchema, feedbackSummaryRowSchema } from './feedback.dto';

createApiDoc({
  method: 'get',
  path: '/api/feedback/summary',
  tags: ['Feedback'],
  summary: 'Feedback received counts per employee',
  response: z.array(feedbackSummaryRowSchema),
  auth: true,
});

createApiDoc({
  method: 'get',
  path: '/api/feedback',
  tags: ['Feedback'],
  summary: 'List feedback notes',
  description: "scope: 'public' (default, every public note), 'received' or 'sent' (the caller's own, including private ones), optionally filtered by employee_id and type.",
  query: z.object({
    scope: z.enum(['public', 'received', 'sent']).optional(),
    employee_id: z.number().int().optional(),
    type: z.enum(['praise', 'constructive', 'peer', 'manager']).optional(),
  }),
  response: z.array(feedbackResponseSchema),
  auth: true,
});

createApiDoc({
  method: 'post',
  path: '/api/feedback',
  tags: ['Feedback'],
  summary: 'Send a feedback note',
  body: createBodySchema,
  response: z.object({ id: z.number().int() }),
  successStatus: 201,
  successDescription: 'Created',
  auth: true,
  errors: { 400: 'Message is required, or to_employee_id is the caller themself' },
});

createApiDoc({
  method: 'delete',
  path: '/api/feedback/{id}',
  tags: ['Feedback'],
  summary: 'Delete a feedback note',
  params: z.object({ id: z.number().int() }),
  response: z.object({ success: z.boolean() }),
  auth: true,
});
