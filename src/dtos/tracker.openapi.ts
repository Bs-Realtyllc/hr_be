import { z } from 'zod';
import { createApiDoc } from '../openapi/create-api-doc';
import {
  recordSegmentBodySchema,
  recordSegmentResponseSchema,
  deleteScreenshotResponseSchema,
  diaryResponseSchema,
} from './tracker.dto';

createApiDoc({
  method: 'get',
  path: '/api/tracker/screenshots/{key}',
  tags: ['Tracker'],
  summary: 'Stream a tracker screenshot',
  description:
    'Proxies the file from MinIO. Not protected by the Bearer header — the desktop app and admin diary view can\'t always attach one — access is granted by the `token` query parameter from the diary\'s screenshot URL.',
  params: z.object({ key: z.string() }),
  query: z.object({ token: z.string() }),
  response: z.string(),
  responseContentType: 'image/png',
  successDescription: 'Screenshot image',
  auth: false,
  errors: { 400: 'Invalid screenshot key', 404: 'Screenshot not found' },
});

createApiDoc({
  method: 'post',
  path: '/api/tracker/segments',
  tags: ['Tracker'],
  summary: 'Record one activity-tracking segment',
  description:
    'Called periodically by the desktop app during an open clock session. The screenshot field is optional multipart — a segment is still recorded if the client-side capture failed. Overlapping segments from a second device recording the same shift are kept for audit but excluded from verified/total time.',
  multipartBody: recordSegmentBodySchema,
  response: recordSegmentResponseSchema,
  successStatus: 201,
  auth: true,
  errors: { 400: 'No open clock session for this employee' },
});

createApiDoc({
  method: 'delete',
  path: '/api/tracker/screenshots/{id}',
  tags: ['Tracker'],
  summary: "Delete a segment's screenshot",
  description: 'Self, or admin/lead for anyone. Excludes the segment from verified time (a segment has exactly one screenshot).',
  params: z.object({ id: z.string().openapi({ description: 'Tracker segment id (Mongo ObjectId).' }) }),
  response: deleteScreenshotResponseSchema,
  auth: true,
  errors: { 403: 'Not allowed to delete this screenshot', 404: 'Screenshot not found' },
});

createApiDoc({
  method: 'get',
  path: '/api/tracker/diary/me',
  tags: ['Tracker'],
  summary: "The caller's own activity diary for one shift",
  query: z.object({ clockId: z.number().int() }),
  response: diaryResponseSchema,
  auth: true,
  errors: { 400: 'clockId is required' },
});

createApiDoc({
  method: 'get',
  path: '/api/tracker/diary',
  tags: ['Tracker'],
  summary: "Any employee's activity diary for one shift",
  description: 'Admin/lead only.',
  query: z.object({ employeeId: z.number().int(), clockId: z.number().int() }),
  response: diaryResponseSchema,
  auth: true,
  roles: ['admin', 'lead'],
  errors: { 400: 'employeeId and clockId are required' },
});
