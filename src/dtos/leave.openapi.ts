import { z } from 'zod';
import { createApiDoc } from '../openapi/create-api-doc';
import {
  createBodySchema,
  updateBodySchema,
  leaveResponseSchema,
  leaveBalanceSchema,
  leaveReportRowSchema,
  outTodaySchema,
  outWeekSchema,
} from './leave.dto';

const idParam = z.object({ id: z.number().int() });

createApiDoc({
  method: 'get',
  path: '/api/leaves/out/today',
  tags: ['Leaves'],
  summary: 'Employees on approved leave today',
  response: z.array(outTodaySchema),
  successDescription: 'Array of employees out today',
  auth: true,
});

createApiDoc({
  method: 'get',
  path: '/api/leaves/out/week',
  tags: ['Leaves'],
  summary: 'Employees on approved leave this week (Mon–Fri)',
  response: z.array(outWeekSchema),
  successDescription: 'Array of employees out this week',
  auth: true,
});

createApiDoc({
  method: 'get',
  path: '/api/leaves/balances/{employeeId}',
  tags: ['Leaves'],
  summary: 'Get leave balances for an employee (current year)',
  description: 'Callers may only view their own balance — the path employeeId must match the caller.',
  params: z.object({ employeeId: z.number().int() }),
  response: z.array(leaveBalanceSchema),
  successDescription: 'Balance per leave type',
  auth: true,
  errors: { 403: 'Cannot view leave balance of other users' },
});

createApiDoc({
  method: 'get',
  path: '/api/leaves/report',
  tags: ['Leaves'],
  summary: 'Leave report for all employees',
  description:
    'Admin only. For the current year, returns each employee\'s total allocated leaves, days taken in the previous and current month (approved leaves only, clipped to month boundaries), and remaining leaves.',
  response: z.array(leaveReportRowSchema),
  successDescription: 'Report rows, one per employee with a leave balance',
  auth: true,
  roles: ['admin'],
});

createApiDoc({
  method: 'get',
  path: '/api/leaves',
  tags: ['Leaves'],
  summary: 'List leave requests',
  description: 'Employees see only their own requests; admins/leads see all and may filter by employee_id.',
  query: z.object({
    employee_id: z.number().int().optional(),
    status: z.enum(['pending', 'approved', 'rejected']).optional(),
  }),
  response: z.array(leaveResponseSchema),
  successDescription: 'Array of leave requests',
  auth: true,
});

createApiDoc({
  method: 'post',
  path: '/api/leaves',
  tags: ['Leaves'],
  summary: 'Submit a leave request',
  description:
    "Emails every employee with role 'lead' a leave_request_submitted notification if they have that preference enabled (see /api/notifications/preferences) — independent of the optional `notify` list, which adds specific employees on top of every lead.",
  body: createBodySchema,
  response: z.object({ id: z.number().int() }),
  successStatus: 201,
  successDescription: 'Created',
  auth: true,
  errors: { 400: 'Validation failed (bad dates, missing fields) or leave dates already passed' },
});

createApiDoc({
  method: 'put',
  path: '/api/leaves/{id}/approve',
  tags: ['Leaves'],
  summary: 'Approve a leave request',
  description:
    'Admin/lead only (leads cannot approve their own request). Deducts the leave days from the employee balance. Fails if the leave\'s dates have already passed. Emails the requester a leave_request notification if that preference is enabled (see /api/notifications/preferences).',
  params: idParam,
  response: z.object({ success: z.boolean() }),
  auth: true,
  roles: ['admin', 'lead'],
  errors: { 400: 'Dates already passed', 404: 'Not found' },
});

createApiDoc({
  method: 'put',
  path: '/api/leaves/{id}/reject',
  tags: ['Leaves'],
  summary: 'Reject a leave request',
  description:
    'Admin/lead only (leads cannot reject their own request). Fails if the leave\'s dates have already passed. Emails the requester a leave_request notification if that preference is enabled (see /api/notifications/preferences).',
  params: idParam,
  response: z.object({ success: z.boolean() }),
  auth: true,
  roles: ['admin', 'lead'],
  errors: { 400: 'Dates already passed', 404: 'Not found' },
});

createApiDoc({
  method: 'put',
  path: '/api/leaves/{id}',
  tags: ['Leaves'],
  summary: 'Update a leave request',
  params: idParam,
  body: updateBodySchema,
  response: z.object({ success: z.boolean() }),
  auth: true,
});

createApiDoc({
  method: 'delete',
  path: '/api/leaves/{id}',
  tags: ['Leaves'],
  summary: 'Cancel a leave request',
  params: idParam,
  response: z.object({ success: z.boolean() }),
  auth: true,
});
