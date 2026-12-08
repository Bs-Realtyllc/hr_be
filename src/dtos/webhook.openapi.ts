import { z } from 'zod';
import { createApiDoc } from '../openapi/create-api-doc';
import { monthEndReportResponseSchema } from './webhook.dto';

createApiDoc({
  method: 'get',
  path: '/api/webhooks/month-end-report',
  tags: ['Webhooks'],
  summary: 'Trigger the month-end report n8n workflow',
  description:
    'Requires the x-webhook-secret header (WEBHOOK_TRIGGER_SECRET) and a configured HMAC_SECRET. Builds leave/performance/financial reports, signs them, and POSTs to WEBHOOK_URL_N8N.',
  response: monthEndReportResponseSchema,
  auth: false,
  errors: {
    401: 'Missing or invalid x-webhook-secret',
    500: 'HMAC_SECRET not configured',
    502: 'n8n webhook returned an error',
    503: 'Error sending the request to the n8n workflow',
  },
});

createApiDoc({
  method: 'get',
  path: '/api/webhooks/{service}/verify',
  tags: ['Webhooks'],
  summary: 'Verification handshake (Meta/WhatsApp-style)',
  description: 'Echoes hub.challenge after optionally checking hub.verify_token against WEBHOOK_VERIFY_TOKEN_<SERVICE> in env.',
  params: z.object({ service: z.string().openapi({ description: 'Labels the sender in logs' }) }),
  query: z.object({
    'hub.mode': z.string().optional(),
    'hub.verify_token': z.string().optional(),
    'hub.challenge': z.string(),
  }),
  response: z.string(),
  successDescription: 'Challenge echoed back as plain text',
  auth: false,
  errors: { 400: 'Missing hub.challenge', 403: 'Verify token mismatch' },
});

createApiDoc({
  method: 'post',
  path: '/api/webhooks/{service}/receive',
  tags: ['Webhooks'],
  summary: 'Receive an event payload from an external service',
  description:
    'Also handles Slack-style POST verification ({ type: "url_verification", challenge }). Always acknowledges with 200 immediately; processing happens after the response. Checks WEBHOOK_SECRET_<SERVICE> via the x-webhook-secret header if configured.',
  params: z.object({ service: z.string() }),
  body: z.object({}).openapi({ description: 'Arbitrary event payload, or a Slack url_verification challenge' }),
  response: z.object({ received: z.boolean() }),
  successDescription: 'Acknowledged (or challenge echoed for Slack verification)',
  auth: false,
  errors: { 401: 'x-webhook-secret mismatch' },
});
