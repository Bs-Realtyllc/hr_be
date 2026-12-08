import { z } from 'zod';
import { createApiDoc } from '../openapi/create-api-doc';
import { updatePreferencesSchema, notificationPreferenceSchema } from './notificationPreference.dto';

createApiDoc({
  method: 'get',
  path: '/api/notifications/preferences',
  tags: ['Notifications'],
  summary: "Get the logged-in employee's notification preferences",
  description:
    "Returns only the notification types relevant to the caller's role, each with its current on/off state. Types with no stored row default to enabled. Even when enabled, delivery still requires the server's MAIL_HOST to be configured.",
  response: z.array(notificationPreferenceSchema),
  auth: true,
});

createApiDoc({
  method: 'put',
  path: '/api/notifications/preferences',
  tags: ['Notifications'],
  summary: 'Update one or more notification preferences',
  description:
    "Upserts the on/off state for one or more notification types. Each type must be relevant to the caller's role — an unknown type, or one belonging to a different role, fails the whole request with a 400.",
  body: updatePreferencesSchema,
  response: z.object({ success: z.boolean() }),
  successDescription: 'Updated',
  auth: true,
  errors: { 400: "Unknown notification type, or a type that doesn't apply to the caller's role" },
});
