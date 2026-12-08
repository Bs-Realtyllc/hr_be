import { z } from 'zod';
import { createApiDoc } from '../openapi/create-api-doc';
import { dashboardStatsSchema, trendPointSchema } from './dashboard.dto';

createApiDoc({
  method: 'get',
  path: '/api/dashboard/stats',
  tags: ['Dashboard'],
  summary: 'Aggregate headcount, leave, and project stats',
  response: dashboardStatsSchema,
  successDescription: 'Stats',
  auth: true,
});

createApiDoc({
  method: 'get',
  path: '/api/dashboard/standup-trend',
  tags: ['Dashboard'],
  summary: 'Standup submission counts for the last 30 days',
  response: z.array(trendPointSchema),
  successDescription: 'Array of daily counts',
  auth: true,
});

createApiDoc({
  method: 'get',
  path: '/api/dashboard/leave-trend',
  tags: ['Dashboard'],
  summary: 'Leave request submission counts for the last 30 days',
  response: z.array(trendPointSchema),
  successDescription: 'Array of daily counts',
  auth: true,
});
