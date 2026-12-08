import { z } from 'zod';
import { createApiDoc } from '../openapi/create-api-doc';
import { saveBodySchema, emailSettingsResponseSchema } from './emailSettings.dto';

const idParam = z.object({ employeeId: z.number().int() });

createApiDoc({
  method: 'get',
  path: '/api/email-settings/{employeeId}',
  tags: ['Email Settings'],
  summary: 'Get SMTP settings for an employee',
  description: 'Never returns the stored password.',
  params: idParam,
  response: emailSettingsResponseSchema,
  successDescription: 'Settings (or null if not configured)',
  auth: true,
  roles: ['admin'],
});

createApiDoc({
  method: 'put',
  path: '/api/email-settings/{employeeId}',
  tags: ['Email Settings'],
  summary: 'Create or update SMTP settings for an employee',
  description: 'smtp_pass is required on first save; omit it on later updates to keep the existing password. Test-verifies the SMTP connection asynchronously when a password is provided.',
  params: idParam,
  body: saveBodySchema,
  response: z.object({ success: z.boolean() }),
  successDescription: 'Saved',
  auth: true,
  errors: { 400: 'Missing required fields' },
});
