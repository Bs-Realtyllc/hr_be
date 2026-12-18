import { z } from 'zod';
import { createApiDoc } from '../openapi/create-api-doc';
import { departmentSchema } from './department.dto';

createApiDoc({
  method: 'get',
  path: '/api/departments',
  tags: ['Departments'],
  summary: 'List departments',
  response: z.array(departmentSchema),
  auth: true,
});
