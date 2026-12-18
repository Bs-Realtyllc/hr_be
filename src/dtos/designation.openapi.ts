import { z } from 'zod';
import { createApiDoc } from '../openapi/create-api-doc';
import { designationSchema } from './designation.dto';

createApiDoc({
  method: 'get',
  path: '/api/designations',
  tags: ['Designations'],
  summary: 'List designations',
  response: z.array(designationSchema),
  auth: true,
});
