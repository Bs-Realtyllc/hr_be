import { z } from 'zod';
import { createApiDoc } from '../openapi/create-api-doc';
import { weeklyReportResponseSchema } from './weeklyReport.dto';

const idParam = z.object({ id: z.number().int() });

createApiDoc({
  method: 'get',
  path: '/api/weekly-reports',
  tags: ['Weekly Reports'],
  summary: 'List weekly reports',
  description: 'Admins/leads see all submissions; other roles see only their own.',
  query: z.object({
    week_start_date: z.string().optional().openapi({ description: 'Filter to one week, YYYY-MM-DD (the Monday of that week).' }),
    year: z.number().int().optional(),
  }),
  response: z.array(weeklyReportResponseSchema),
  successDescription: 'Array of reports',
  auth: true,
});

createApiDoc({
  method: 'post',
  path: '/api/weekly-reports',
  tags: ['Weekly Reports'],
  summary: 'Submit a weekly report file',
  description: 'Multipart upload. Accepts .pdf/.ppt/.pptx up to 20 MB. week_start_date is derived server-side from the current date, not sent by the client.',
  multipartBody: z.object({
    file: z.string().openapi({ type: 'string', format: 'binary' } as any),
    employee_id: z.coerce.number().int(),
    title: z.string(),
    notes: z.string().optional(),
  }),
  response: z.object({ id: z.number().int() }),
  successStatus: 201,
  successDescription: 'Created',
  auth: true,
  errors: { 400: 'employee_id and title are required, or no file uploaded' },
});

createApiDoc({
  method: 'get',
  path: '/api/weekly-reports/{id}/download',
  tags: ['Weekly Reports'],
  summary: 'Download a report file',
  description: 'Non-privileged users may only download their own reports.',
  params: idParam,
  response: z.string(),
  responseContentType: 'application/octet-stream',
  successDescription: 'File stream',
  auth: true,
});

createApiDoc({
  method: 'delete',
  path: '/api/weekly-reports/{id}',
  tags: ['Weekly Reports'],
  summary: 'Delete a report',
  description: 'Non-privileged users may only delete their own reports. Also removes the file from disk.',
  params: idParam,
  response: z.object({ success: z.boolean() }),
  successDescription: 'Deleted',
  auth: true,
});
