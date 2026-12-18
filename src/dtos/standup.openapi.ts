import { z } from 'zod';
import { createApiDoc } from '../openapi/create-api-doc';
import { createBodySchema, standupResponseSchema } from './standup.dto';

createApiDoc({
  method: 'get',
  path: '/api/standups',
  tags: ['Standups'],
  summary: 'List standups',
  description: 'Visibility follows the role hierarchy (by the author role): interns see interns; employees see interns and employees; leads see interns, employees and leads; admins see everyone. Anyone may filter by employee_id within that scope. Capped at 200 rows.',
  query: z.object({
    date: z.string().optional().openapi({ description: 'Exact date filter (YYYY-MM-DD)' }),
    start_date: z.string().optional().openapi({ description: 'Ignored if `date` is set' }),
    end_date: z.string().optional().openapi({ description: 'Ignored if `date` is set' }),
    employee_id: z.number().int().optional(),
  }),
  response: z.array(standupResponseSchema),
  successDescription: 'Array of standups',
  auth: true,
});

createApiDoc({
  method: 'post',
  path: '/api/standups',
  tags: ['Standups'],
  summary: 'Submit a standup',
  description: 'Upserts — submitting again for the same day overwrites the previous entry. Also mirrors the standup to Discord if DISCORD_BOT_URL is configured.',
  body: createBodySchema,
  response: z.object({ id: z.number().int() }),
  successStatus: 201,
  successDescription: 'Created',
  auth: true,
});

createApiDoc({
  method: 'get',
  path: '/api/standups/today',
  tags: ['Standups'],
  summary: "All standups submitted today (own only unless admin/lead)",
  response: z.array(standupResponseSchema),
  successDescription: "Array of today's standups",
  auth: true,
});
