import { z } from 'zod';
import { createApiDoc } from '../openapi/create-api-doc';
import { createBodySchema, holidayResponseSchema } from './holiday.dto';

createApiDoc({
  method: 'get',
  path: '/api/holidays',
  tags: ['Holidays'],
  summary: 'List holidays',
  query: z.object({ year: z.number().int().optional() }),
  response: z.array(holidayResponseSchema),
  successDescription: 'Array of holidays',
  auth: true,
});

createApiDoc({
  method: 'post',
  path: '/api/holidays',
  tags: ['Holidays'],
  summary: 'Create a holiday',
  body: createBodySchema,
  response: z.object({ id: z.number().int() }),
  successStatus: 201,
  successDescription: 'Created',
  auth: true,
  roles: ['admin'],
});

createApiDoc({
  method: 'delete',
  path: '/api/holidays/{id}',
  tags: ['Holidays'],
  summary: 'Delete a holiday',
  params: z.object({ id: z.number().int() }),
  response: z.object({ success: z.boolean() }),
  auth: true,
  roles: ['admin'],
});
