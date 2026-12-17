import { z } from 'zod';
import { createApiDoc } from '../openapi/create-api-doc';
import { createBodySchema, leaveTypeResponseSchema, updateBodySchema } from './leaveType.dto';

createApiDoc({
  method: 'get',
  path: '/api/leave-types',
  tags: ['Leave Types'],
  summary: 'List leave types',
  description: 'Every signed-in role: the active types (for the leave request form). Admins can pass all=true to include deactivated ones (Settings → Leave Policy).',
  query: z.object({ all: z.enum(['true', 'false']).optional() }),
  response: z.array(leaveTypeResponseSchema),
  auth: true,
});

createApiDoc({
  method: 'post',
  path: '/api/leave-types',
  tags: ['Leave Types'],
  summary: 'Add a leave type',
  description: 'Admin only. The key is made from the name and never changes afterwards.',
  body: createBodySchema,
  response: leaveTypeResponseSchema,
  successStatus: 201,
  successDescription: 'Created',
  auth: true,
  roles: ['admin'],
  errors: { 400: 'Invalid fields', 409: 'A leave type with that name already exists' },
});

createApiDoc({
  method: 'put',
  path: '/api/leave-types/{key}',
  tags: ['Leave Types'],
  summary: 'Update a leave type',
  description: "Admin only. Set active false to stop offering it (types are never deleted, so old requests keep their type). Changing the days also updates this year's balances; days already taken are unchanged.",
  params: z.object({ key: z.string() }),
  body: updateBodySchema,
  response: leaveTypeResponseSchema,
  auth: true,
  roles: ['admin'],
  errors: { 400: 'Invalid fields', 404: 'No such leave type', 409: 'A leave type with that name already exists' },
});
