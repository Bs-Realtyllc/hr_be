import { z } from 'zod';
import { createApiDoc } from '../openapi/create-api-doc';
import { standupSubmitBodySchema } from './discord.dto';

createApiDoc({
  method: 'post',
  path: '/api/discord/standup',
  tags: ['Discord'],
  summary: 'Discord Webhook Events / Interactions endpoint',
  description:
    'Handles Discord PING handshakes and the /standup slash command. Requires a valid Ed25519 signature (X-Signature-Ed25519 / X-Signature-Timestamp headers) verified against DISCORD_PUBLIC_KEY.',
  body: z.object({}).openapi({ description: 'Raw Discord interaction payload' }),
  response: z.object({}).openapi({ description: 'Interaction response (PING ack or slash-command reply)' }),
  successDescription: 'Interaction response (PING ack or slash-command reply)',
  auth: false,
  errors: { 401: 'Missing or invalid signature', 500: 'DISCORD_PUBLIC_KEY not configured' },
});

createApiDoc({
  method: 'post',
  path: '/api/discord/standup-submit',
  tags: ['Discord'],
  summary: 'Internal endpoint used by the discord.js bot to record a confirmed standup',
  description: 'Protected by a shared secret header (X-Internal-Token) instead of a Discord signature.',
  body: standupSubmitBodySchema,
  response: z.object({ success: z.boolean(), employee: z.string() }),
  successDescription: 'Saved',
  auth: false,
  errors: {
    400: 'Missing required fields: discordName, workedOn, completed',
    401: 'Wrong internal token',
    404: 'No employee found matching discordName',
    500: 'DISCORD_PUBLIC_KEY / DISCORD_INTERNAL_TOKEN not configured, or a database error',
  },
});
