import { z } from 'zod';
import { createApiDoc } from '../openapi/create-api-doc';
import { saveBodySchema, companySettingsResponseSchema, teamAccessMemberSchema } from './companySettings.dto';

createApiDoc({
  method: 'get',
  path: '/api/company',
  tags: ['Company'],
  summary: 'Get company profile',
  description: 'Available to every authenticated role as read-only. All fields are null until an admin saves this for the first time.',
  response: companySettingsResponseSchema,
  auth: true,
});

createApiDoc({
  method: 'put',
  path: '/api/company',
  tags: ['Company'],
  summary: 'Update company profile',
  description: 'Admin only. Upserts the singleton company_settings row — there is only ever one.',
  body: saveBodySchema,
  response: z.object({ success: z.boolean() }),
  successDescription: 'Updated',
  auth: true,
  roles: ['admin'],
  errors: { 400: 'Missing or invalid name/email/website' },
});

createApiDoc({
  method: 'get',
  path: '/api/company/team-access',
  tags: ['Company'],
  summary: 'List employees who currently have platform access',
  description: 'Admin only. Read-only snapshot of every non-terminated employee — there is no revoke/grant endpoint yet.',
  response: z.array(teamAccessMemberSchema),
  auth: true,
  roles: ['admin'],
});
