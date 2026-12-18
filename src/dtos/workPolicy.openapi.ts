import { z } from 'zod';
import { createApiDoc } from '../openapi/create-api-doc';
import { saveBodySchema, workPolicyResponseSchema } from './workPolicy.dto';

createApiDoc({
  method: 'get',
  path: '/api/work-policy',
  tags: ['Work Policy'],
  summary: 'Get the work week and overtime cap',
  description: 'Admin only. Weekly days off (used for working days in the attendance report) and the monthly overtime cap (used by the overtime report).',
  response: workPolicyResponseSchema,
  auth: true,
  roles: ['admin'],
});

createApiDoc({
  method: 'put',
  path: '/api/work-policy',
  tags: ['Work Policy'],
  summary: 'Update the work week and overtime cap',
  description: 'Admin only. Stored on the company_settings row; PUT /api/company does not change these fields.',
  body: saveBodySchema,
  response: z.object({ success: z.boolean() }),
  successDescription: 'Updated',
  auth: true,
  roles: ['admin'],
  errors: { 400: 'Invalid day numbers, every day marked off, or an overtime cap outside 0–300' },
});
