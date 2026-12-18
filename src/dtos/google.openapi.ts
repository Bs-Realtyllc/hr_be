import { z } from 'zod';
import { createApiDoc } from '../openapi/create-api-doc';
import { googleAuthUrlSchema, googleStatusSchema, googleSyncResultSchema } from './google.dto';

createApiDoc({
  method: 'get',
  path: '/api/google/auth-url',
  tags: ['Google Calendar'],
  summary: 'Get the Google OAuth consent URL',
  description: 'Admin only.',
  response: googleAuthUrlSchema,
  successDescription: 'Auth URL',
  auth: true,
  roles: ['admin'],
  errors: { 500: 'OAuth client not configured' },
});

createApiDoc({
  method: 'get',
  path: '/api/google/callback',
  tags: ['Google Calendar'],
  summary: 'OAuth redirect target (called by Google, not the frontend)',
  description:
    "Exchanges the auth code for tokens, stores them, registers the webhook channel when GOOGLE_WEBHOOK_URL is set, and redirects back to the admin's Profile → Integrations tab.",
  query: z.object({
    code: z.string().optional().openapi({ description: 'Sent by Google when the admin allows access' }),
    error: z.string().optional().openapi({ description: 'Sent by Google instead of code when the admin cancels (e.g. access_denied)' }),
  }),
  response: z.object({}),
  successStatus: 302,
  successDescription: 'Redirect to FRONTEND_URL/profile?tab=integrations&google=connected | cancelled | error',
  auth: false,
});

createApiDoc({
  method: 'get',
  path: '/api/google/status',
  tags: ['Google Calendar'],
  summary: 'Get Google Calendar connection status',
  response: googleStatusSchema,
  successDescription: 'Status',
  auth: true,
});

createApiDoc({
  method: 'delete',
  path: '/api/google/disconnect',
  tags: ['Google Calendar'],
  summary: 'Disconnect Google Calendar',
  description: 'Admin only. Stops the push-notification channel and clears stored tokens.',
  response: z.object({ success: z.boolean() }),
  successDescription: 'Disconnected',
  auth: true,
  roles: ['admin'],
  errors: { 502: 'Google token revoked (reconnect Google Calendar)', 503: 'Google not connected' },
});

createApiDoc({
  method: 'post',
  path: '/api/google/sync',
  tags: ['Google Calendar'],
  summary: 'Manually sync upcoming Google Calendar events into meetings',
  response: googleSyncResultSchema,
  successDescription: 'Sync result',
  auth: true,
  errors: { 502: 'Google token revoked (reconnect Google Calendar)', 503: 'Google not connected' },
});

createApiDoc({
  method: 'post',
  path: '/api/google/webhook',
  tags: ['Google Calendar'],
  summary: 'Google Calendar push-notification receiver',
  description: 'Called by Google, not the frontend. No auth — responds 200 immediately, then syncs in the background.',
  query: z.object({}),
  response: z.object({}),
  successDescription: 'Acknowledged',
  auth: false,
});
