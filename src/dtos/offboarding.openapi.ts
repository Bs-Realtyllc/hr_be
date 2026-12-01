import { z } from 'zod';
import { createApiDoc } from '../openapi/create-api-doc';
import {
  initiateBodySchema,
  updateTaskBodySchema,
  offboardingResponseSchema,
  offboardingWithTasksResponseSchema,
  offboardingTaskSchema,
  OFFBOARDING_STATUSES,
} from './offboarding.dto';

const idParam = z.object({ id: z.number().int() });

createApiDoc({
  method: 'get',
  path: '/api/offboarding',
  tags: ['Offboarding'],
  summary: 'List offboarding records',
  query: z.object({ status: z.enum(OFFBOARDING_STATUSES).optional() }),
  response: z.array(offboardingResponseSchema),
  auth: true,
  roles: ['admin', 'lead'],
});

createApiDoc({
  method: 'post',
  path: '/api/offboarding',
  tags: ['Offboarding'],
  summary: 'Initiate offboarding for an employee',
  description: 'Seeds the standard HR/IT/finance/manager exit checklist and emails the employee that offboarding has started.',
  body: initiateBodySchema,
  response: offboardingResponseSchema,
  successStatus: 201,
  auth: true,
  roles: ['admin', 'lead'],
  errors: { 400: 'last_working_day cannot be before notice_date' },
});

createApiDoc({
  method: 'get',
  path: '/api/offboarding/employee/{employeeId}',
  tags: ['Offboarding'],
  summary: "List an employee's offboarding history",
  params: z.object({ employeeId: z.number().int() }),
  response: z.array(offboardingResponseSchema),
  auth: true,
  roles: ['admin', 'lead'],
});

createApiDoc({
  method: 'get',
  path: '/api/offboarding/{id}',
  tags: ['Offboarding'],
  summary: 'Get an offboarding record with its checklist tasks',
  params: idParam,
  response: offboardingWithTasksResponseSchema,
  auth: true,
  roles: ['admin', 'lead'],
  errors: { 404: 'Offboarding record not found' },
});

createApiDoc({
  method: 'patch',
  path: '/api/offboarding/{id}/tasks/{taskId}',
  tags: ['Offboarding'],
  summary: 'Update one checklist task',
  params: z.object({ id: z.number().int(), taskId: z.number().int() }),
  body: updateTaskBodySchema,
  response: z.array(offboardingTaskSchema),
  successDescription: 'Every task for this offboarding record, after the update',
  auth: true,
  roles: ['admin', 'lead'],
});

createApiDoc({
  method: 'put',
  path: '/api/offboarding/{id}/complete',
  tags: ['Offboarding'],
  summary: 'Complete an offboarding',
  description: "Sets status to completed and revokes the employee's platform access. Emails the employee that offboarding is complete.",
  params: idParam,
  response: offboardingResponseSchema,
  auth: true,
  roles: ['admin'],
});

createApiDoc({
  method: 'put',
  path: '/api/offboarding/{id}/cancel',
  tags: ['Offboarding'],
  summary: 'Cancel an offboarding',
  description: 'Reverts the employee out of the offboarding flow (previous_status is kept for audit purposes).',
  params: idParam,
  response: offboardingResponseSchema,
  auth: true,
  roles: ['admin'],
});
