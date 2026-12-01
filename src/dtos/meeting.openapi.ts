import { z } from 'zod';
import { createApiDoc } from '../openapi/create-api-doc';
import { createBodySchema, meetingResponseSchema, rangeQuerySchema } from './meeting.dto';

createApiDoc({
  method: 'get',
  path: '/api/google/meetings',
  tags: ['Meetings'],
  summary: 'List scheduled meetings',
  description: 'With from/to: scheduled meetings that overlap [from, to). Without either: scheduled meetings from 7 days ago onward.',
  query: rangeQuerySchema,
  response: z.array(meetingResponseSchema),
  successDescription: 'Array of meetings, earliest first',
  auth: true,
  errors: { 400: 'from/to not an ISO date-time with a timezone, or from not before to' },
});

createApiDoc({
  method: 'post',
  path: '/api/google/meetings',
  tags: ['Meetings'],
  summary: 'Create a meeting',
  description: 'Also creates a matching Google Calendar event with a Meet link, and Google emails each attendee an invitation.',
  body: createBodySchema,
  response: meetingResponseSchema,
  successStatus: 201,
  successDescription: 'Created — the saved meeting, same shape as the list',
  auth: true,
  errors: {
    400: 'Missing required fields, or end_datetime not after start_datetime',
    502: 'Google Calendar error',
  },
});

createApiDoc({
  method: 'put',
  path: '/api/google/meetings/{id}',
  tags: ['Meetings'],
  summary: 'Edit a meeting',
  description:
    'Only the creator or an admin. Takes the full body (same as create). Updates the Google Calendar event first, keeping its Meet link, and Google emails the attendees the change; if Google fails nothing is changed.',
  params: z.object({ id: z.number().int() }),
  body: createBodySchema,
  response: meetingResponseSchema,
  successDescription: 'The updated meeting',
  auth: true,
  errors: {
    400: 'Missing required fields, or end_datetime not after start_datetime',
    403: 'Not the creator or an admin',
    404: 'Not found, or already cancelled',
    502: 'Google Calendar error',
  },
});

createApiDoc({
  method: 'delete',
  path: '/api/google/meetings/{id}',
  tags: ['Meetings'],
  summary: 'Cancel a meeting',
  description:
    'Only the creator or an admin may cancel. Deletes the Google Calendar event first (Google emails the attendees a cancellation; already gone on Google counts as done), then soft-deletes the row (status = cancelled). If Google fails, nothing is changed.',
  params: z.object({ id: z.number().int() }),
  response: z.object({ success: z.boolean() }),
  successDescription: 'Cancelled',
  auth: true,
  errors: {
    403: 'Not authorized',
    404: 'Not found, or already cancelled',
    502: 'Google Calendar error',
  },
});
