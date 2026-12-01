import { z } from 'zod';
import { createApiDoc } from '../openapi/create-api-doc';
import { createBodySchema, cultureEventResponseSchema } from './cultureEvent.dto';

createApiDoc({
  method: 'get',
  path: '/api/events/upcoming',
  tags: ['Events'],
  summary: 'Events in the next 30 days',
  response: z.array(cultureEventResponseSchema),
  successDescription: 'Array of upcoming events',
  auth: true,
});

createApiDoc({
  method: 'get',
  path: '/api/events',
  tags: ['Events'],
  summary: 'List all culture events (latest 50)',
  response: z.array(cultureEventResponseSchema),
  successDescription: 'Array of events',
  auth: true,
});

createApiDoc({
  method: 'post',
  path: '/api/events',
  tags: ['Events'],
  summary: 'Create a culture event',
  body: createBodySchema,
  response: z.object({ id: z.number().int() }),
  successStatus: 201,
  successDescription: 'Created',
  auth: true,
  roles: ['admin', 'lead'],
});
