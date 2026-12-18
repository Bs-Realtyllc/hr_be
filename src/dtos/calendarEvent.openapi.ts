import { z } from 'zod';
import { createApiDoc } from '../openapi/create-api-doc';
import { bodySchema, calendarEventResponseSchema, rangeQuerySchema } from './calendarEvent.dto';

const idParam = z.object({ id: z.number().int() });

createApiDoc({
  method: 'get',
  path: '/api/calendar-events',
  tags: ['Calendar Events'],
  summary: 'List calendar events',
  description:
    "Events that overlap [from, to), earliest first — an event past the viewer's midnight shows on each day it touches. Without from/to, all events.",
  query: rangeQuerySchema,
  response: z.array(calendarEventResponseSchema),
  successDescription: 'Array of events',
  auth: true,
  errors: { 400: 'from/to not an ISO date-time with a timezone, or from not before to' },
});

createApiDoc({
  method: 'post',
  path: '/api/calendar-events',
  tags: ['Calendar Events'],
  summary: 'Create a calendar event (admin)',
  body: bodySchema,
  response: calendarEventResponseSchema,
  successStatus: 201,
  successDescription: 'The saved event',
  auth: true,
  roles: ['admin'],
  errors: { 400: 'Invalid body (e.g. location missing for an in-person event)' },
});

createApiDoc({
  method: 'get',
  path: '/api/calendar-events/{id}',
  tags: ['Calendar Events'],
  summary: 'Get one calendar event',
  params: idParam,
  response: calendarEventResponseSchema,
  successDescription: 'The event',
  auth: true,
  errors: { 404: 'Event not found' },
});

createApiDoc({
  method: 'put',
  path: '/api/calendar-events/{id}',
  tags: ['Calendar Events'],
  summary: 'Edit a calendar event (admin)',
  description: 'Takes the full body, same as create.',
  params: idParam,
  body: bodySchema,
  response: calendarEventResponseSchema,
  successDescription: 'The updated event',
  auth: true,
  roles: ['admin'],
  errors: { 400: 'Invalid body', 404: 'Event not found' },
});

createApiDoc({
  method: 'delete',
  path: '/api/calendar-events/{id}',
  tags: ['Calendar Events'],
  summary: 'Delete a calendar event (admin)',
  description: 'Removes the row for good.',
  params: idParam,
  response: z.object({ success: z.boolean() }),
  successDescription: 'Deleted',
  auth: true,
  roles: ['admin'],
  errors: { 404: 'Event not found' },
});
