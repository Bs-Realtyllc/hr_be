import { z } from 'zod';
import { createApiDoc } from '../openapi/create-api-doc';

createApiDoc({
  method: 'get',
  path: '/api/health',
  tags: ['Health'],
  summary: 'Service health check',
  response: z.object({ status: z.string().openapi({ example: 'ok' }), timestamp: z.string().datetime() }),
  auth: false,
});
