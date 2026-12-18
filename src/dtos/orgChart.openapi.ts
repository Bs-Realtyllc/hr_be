import { z } from 'zod';
import { createApiDoc } from '../openapi/create-api-doc';
import { orgChartNodeSchema } from './orgChart.dto';

createApiDoc({
  method: 'get',
  path: '/api/org-chart',
  tags: ['Org Chart'],
  summary: 'Get the company org chart',
  description: 'Visible to every logged-in employee. manager_id links each node into a tree.',
  response: z.array(orgChartNodeSchema),
  auth: true,
});
