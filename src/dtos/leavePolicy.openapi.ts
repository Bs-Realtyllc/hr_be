import { z } from 'zod';
import { createApiDoc } from '../openapi/create-api-doc';
import { saveBodySchema, leavePolicyResponseSchema } from './leavePolicy.dto';

createApiDoc({
  method: 'get',
  path: '/api/leave-policy',
  tags: ['Leave Policy'],
  summary: 'Get the yearly leave allotment',
  description: 'Admin only. Days per year each employee gets for every leave type.',
  response: leavePolicyResponseSchema,
  auth: true,
  roles: ['admin'],
});

createApiDoc({
  method: 'put',
  path: '/api/leave-policy',
  tags: ['Leave Policy'],
  summary: 'Update the yearly leave allotment',
  description:
    "Admin only. Saves the days per year for every leave type and applies them to the current year's balances: each employee's total becomes the new number, days already taken are unchanged. New employees and later years start from these numbers.",
  body: saveBodySchema,
  response: z.object({ success: z.boolean() }),
  successDescription: 'Updated',
  auth: true,
  roles: ['admin'],
  errors: { 400: 'A leave type is missing, or its days are not a whole number from 0 to 365' },
});
