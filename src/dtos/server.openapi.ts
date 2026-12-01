import { z } from 'zod';
import { createApiDoc } from '../openapi/create-api-doc';
import { createBodySchema, updateBodySchema, serverResponseSchema } from './server.dto';

const idParam = z.object({ id: z.number().int() });

createApiDoc({
  method: 'get',
  path: '/api/servers',
  tags: ['Servers'],
  summary: 'List servers',
  query: z.object({
    project_id: z.number().int().optional(),
    show_sensitive: z.coerce.boolean().optional().openapi({ description: 'Reveal masked sensitive fields.' }),
  }),
  response: z.array(serverResponseSchema),
  successDescription: 'Array of servers',
  auth: true,
  roles: ['admin'],
});

createApiDoc({
  method: 'post',
  path: '/api/servers',
  tags: ['Servers'],
  summary: 'Register a server',
  body: createBodySchema,
  response: z.object({ id: z.number().int() }),
  successStatus: 201,
  successDescription: 'Created',
  auth: true,
  roles: ['admin'],
});

createApiDoc({
  method: 'put',
  path: '/api/servers/{id}',
  tags: ['Servers'],
  summary: 'Update server details',
  params: idParam,
  body: updateBodySchema,
  response: z.object({ success: z.boolean() }),
  successDescription: 'Updated',
  auth: true,
  roles: ['admin'],
});

createApiDoc({
  method: 'delete',
  path: '/api/servers/{id}',
  tags: ['Servers'],
  summary: 'Delete a server record',
  params: idParam,
  response: z.object({ success: z.boolean() }),
  successDescription: 'Deleted',
  auth: true,
  roles: ['admin'],
});
