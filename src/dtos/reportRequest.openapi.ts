import { z } from 'zod';
import { createApiDoc } from '../openapi/create-api-doc';
import {
  createReportRequestSchema, reportRequestIdParam, reportRequestSchema, updateReportRequestSchema,
} from './reportRequest.dto';

createApiDoc({
  method: 'get',
  path: '/api/report-requests',
  tags: ['Report Requests'],
  summary: 'List report requests',
  description: 'Admins see every request; leads see only their own. Newest first.',
  response: z.array(reportRequestSchema),
  auth: true,
  roles: ['admin', 'lead'],
});

createApiDoc({
  method: 'post',
  path: '/api/report-requests',
  tags: ['Report Requests'],
  summary: 'Ask for a new report',
  body: createReportRequestSchema,
  response: reportRequestSchema,
  successStatus: 201,
  auth: true,
  roles: ['admin', 'lead'],
});

createApiDoc({
  method: 'patch',
  path: '/api/report-requests/{id}',
  tags: ['Report Requests'],
  summary: "Change a report request's status",
  params: reportRequestIdParam,
  body: updateReportRequestSchema,
  response: reportRequestSchema,
  auth: true,
  roles: ['admin'],
});
