import { z } from 'zod';
import { createApiDoc } from '../openapi/create-api-doc';
import { monthlyReportResponseSchema } from './monthlyReport.dto';

const idParam = z.object({ id: z.number().int() });

createApiDoc({
  method: 'get',
  path: '/api/reports',
  tags: ['Reports'],
  summary: 'List monthly reports',
  description: 'Admins/leads see all submissions; other roles see only their own.',
  query: z.object({
    month: z.number().int().min(1).max(12).optional(),
    year: z.number().int().optional(),
  }),
  response: z.array(monthlyReportResponseSchema),
  successDescription: 'Array of reports',
  auth: true,
});

createApiDoc({
  method: 'post',
  path: '/api/reports',
  tags: ['Reports'],
  summary: 'Submit a monthly report file',
  description: 'Multipart upload. Accepts .pdf/.pptx/.ppt/.docx/.doc up to 20 MB.',
  multipartBody: z.object({
    file: z.string().openapi({ type: 'string', format: 'binary' } as any),
    employee_id: z.coerce.number().int(),
    title: z.string(),
    month: z.coerce.number().int().min(1).max(12),
    year: z.coerce.number().int(),
    notes: z.string().optional(),
  }),
  response: z.object({ id: z.number().int() }),
  successStatus: 201,
  successDescription: 'Created',
  auth: true,
  errors: { 400: 'Missing required fields or no file' },
});

createApiDoc({
  method: 'get',
  path: '/api/reports/{id}/download',
  tags: ['Reports'],
  summary: 'Download a report file',
  description: 'Non-privileged users may only download their own reports.',
  params: idParam,
  response: z.string(),
  responseContentType: 'application/octet-stream',
  successDescription: 'File stream',
  auth: true,
  errors: { 403: 'Access denied', 404: 'Not found' },
});

createApiDoc({
  method: 'delete',
  path: '/api/reports/{id}',
  tags: ['Reports'],
  summary: 'Delete a report',
  description: 'Non-privileged users may only delete their own reports. Also removes the file from disk.',
  params: idParam,
  response: z.object({ success: z.boolean() }),
  successDescription: 'Deleted',
  auth: true,
});
