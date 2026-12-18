import { z } from 'zod';
import { createApiDoc } from '../openapi/create-api-doc';
import { saveBodySchema, serviceCredentialResponseSchema } from './serviceCredential.dto';

const idParam = z.object({ employeeId: z.number().int() });

createApiDoc({
  method: 'get',
  path: '/api/service-credentials/{employeeId}',
  tags: ['Service Credentials'],
  summary: "List an employee's stored service credentials",
  description: 'Never returns stored passwords.',
  params: idParam,
  response: z.array(serviceCredentialResponseSchema),
  successDescription: 'Array of credentials',
  auth: false,
});

createApiDoc({
  method: 'post',
  path: '/api/service-credentials/{employeeId}',
  tags: ['Service Credentials'],
  summary: 'Create or update a service credential',
  description: 'Upserts on (employee_id, service_name). Password is left unchanged if omitted/blank.',
  params: idParam,
  body: saveBodySchema,
  response: z.object({ success: z.boolean() }),
  successDescription: 'Saved',
  auth: false,
  errors: { 400: 'service_name required' },
});
