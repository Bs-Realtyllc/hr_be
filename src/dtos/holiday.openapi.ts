import { z } from 'zod';
import { createApiDoc } from '../openapi/create-api-doc';
import { bulkCreateBodySchema, createBodySchema, holidayResponseSchema } from './holiday.dto';

createApiDoc({
  method: 'get',
  path: '/api/holidays',
  tags: ['Holidays'],
  summary: 'List holidays',
  query: z.object({ year: z.number().int().optional() }),
  response: z.array(holidayResponseSchema),
  successDescription: 'Array of holidays',
  auth: true,
});

createApiDoc({
  method: 'post',
  path: '/api/holidays',
  tags: ['Holidays'],
  summary: 'Create a holiday, or one per day for a date range',
  description: 'Admin only. With end_date, adds a holiday for every day from holiday_date to end_date in one transaction. If any of those days already has a holiday, nothing is added (409, naming the day).',
  body: createBodySchema,
  response: z.object({
    id: z.number().int().openapi({ description: 'Id of the first day added.' }),
    ids: z.array(z.number().int()).openapi({ description: 'Ids of every day added, in date order.' }),
  }),
  successStatus: 201,
  successDescription: 'Created',
  auth: true,
  roles: ['admin'],
  errors: { 400: 'Missing name, bad date, end date before start, or a range over 31 days', 409: 'A day in the range already has a holiday' },
});

createApiDoc({
  method: 'post',
  path: '/api/holidays/bulk',
  tags: ['Holidays'],
  summary: 'Add many holidays at once',
  description: 'Admin only. Used by Settings → Holidays → Bulk add (Excel upload or pasted list). Every day is added in one transaction, or nothing is: if a day already has a holiday, or two rows share a day, the request fails (409, naming the day).',
  body: bulkCreateBodySchema,
  response: z.object({
    ids: z.array(z.number().int()),
    count: z.number().int().openapi({ description: 'Days added (a range counts each day).' }),
  }),
  successStatus: 201,
  successDescription: 'Created',
  auth: true,
  roles: ['admin'],
  errors: { 400: 'A row has a missing name, bad date, end before start, or a range over 31 days; or more than 100 rows', 409: 'A day already has a holiday, or appears in two rows' },
});

createApiDoc({
  method: 'delete',
  path: '/api/holidays/{id}',
  tags: ['Holidays'],
  summary: 'Delete a holiday',
  params: z.object({ id: z.number().int() }),
  response: z.object({ success: z.boolean() }),
  auth: true,
  roles: ['admin'],
});
