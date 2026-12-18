import { z } from 'zod';
import { createApiDoc } from '../openapi/create-api-doc';
import { createBodySchema, updateBodySchema, overtimeResponseSchema } from './overtime.dto';

const idParam = z.object({ id: z.number().int() });

createApiDoc({
  method: 'get',
  path: '/api/overtime',
  tags: ['Overtime'],
  summary: 'List overtime requests',
  description: 'Employees see only their own requests; admins/leads see all and may filter by employee_id.',
  query: z.object({
    employee_id: z.number().int().optional(),
    status: z.enum(['pending', 'approved', 'rejected']).optional(),
  }),
  response: z.array(overtimeResponseSchema),
  successDescription: 'Array of overtime requests',
  auth: true,
});

createApiDoc({
  method: 'post',
  path: '/api/overtime',
  tags: ['Overtime'],
  summary: 'Submit an overtime request',
  description: "Emails every employee with role 'lead' an overtime_request_submitted notification if they have that preference enabled (see /api/notifications/preferences).",
  body: createBodySchema,
  response: z.object({ id: z.number().int() }),
  successStatus: 201,
  successDescription: 'Created',
  auth: true,
});

createApiDoc({
  method: 'put',
  path: '/api/overtime/{id}',
  tags: ['Overtime'],
  summary: 'Edit a pending overtime request',
  description: 'Only the owning employee may edit, and only while status is still "pending".',
  params: idParam,
  body: updateBodySchema,
  response: z.object({ success: z.boolean() }),
  successDescription: 'Updated',
  auth: true,
  errors: { 400: 'Not pending', 403: 'Not the owner', 404: 'Not found' },
});

createApiDoc({
  method: 'delete',
  path: '/api/overtime/{id}',
  tags: ['Overtime'],
  summary: 'Cancel a pending overtime request',
  description: 'Only the owning employee may cancel, and only while status is still "pending". Permanently deletes the row.',
  params: idParam,
  response: z.object({ success: z.boolean() }),
  successDescription: 'Cancelled',
  auth: true,
  errors: { 400: 'Not pending', 403: 'Not the owner', 404: 'Not found' },
});

createApiDoc({
  method: 'put',
  path: '/api/overtime/{id}/approve',
  tags: ['Overtime'],
  summary: 'Approve an overtime request',
  description:
    "Admin/lead only (leads cannot approve their own request). Calculates hourly/overtime pay from the employee's configured salary and records a payroll adjustment. Fails if the employee's salary isn't set yet. Emails the requester an overtime_request notification if that preference is enabled (see /api/notifications/preferences).",
  params: idParam,
  response: z.object({ success: z.boolean(), amount: z.number() }),
  successDescription: 'Approved',
  auth: true,
  errors: {
    400: "Not pending, or employee salary not configured",
    403: 'Insufficient permissions, or leads cannot approve their own request',
    404: 'Not found',
  },
});

createApiDoc({
  method: 'put',
  path: '/api/overtime/{id}/reject',
  tags: ['Overtime'],
  summary: 'Reject an overtime request',
  description: "Admin/lead only (leads cannot reject their own request). Emails the requester an overtime_request notification if that preference is enabled (see /api/notifications/preferences).",
  params: idParam,
  response: z.object({ success: z.boolean() }),
  successDescription: 'Rejected',
  auth: true,
  errors: {
    400: 'Not pending',
    403: 'Insufficient permissions, or leads cannot reject their own request',
    404: 'Not found',
  },
});

createApiDoc({
  method: 'put',
  path: '/api/overtime/{id}/reconcile',
  tags: ['Overtime'],
  summary: 'Reconcile an approved "worked" overtime request against its linked clock sessions',
  description:
    'Recomputes actual_hours and the payroll amount from the linked clock sessions (now that any estimated clock-outs have settled), and records whether the result still needs reconciliation.',
  params: idParam,
  response: z.object({
    success: z.boolean(),
    actual_hours: z.number(),
    amount: z.number(),
    clocked_seconds_estimated: z.boolean(),
  }),
  successDescription: 'Reconciled',
  auth: true,
});
