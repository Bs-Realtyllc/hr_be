import { z } from 'zod';
import { createApiDoc } from '../openapi/create-api-doc';
import {
  onboardProfileSchema,
  onboardDraftResponseSchema,
  onboardSubmitBodySchema,
  adminAccessRequestSchema,
} from './onboard.dto';

createApiDoc({
  method: 'get',
  path: '/api/onboard',
  tags: ['Onboard'],
  summary: 'List active onboarding profiles',
  description: 'Admin or lead. Returns only profiles with is_active = true.',
  query: z.object({ type: z.enum(['intern', 'employee', 'all']).optional().openapi({ description: 'Filter by role.', default: 'all' }) }),
  response: z.array(onboardProfileSchema),
  successDescription: 'List of onboarding profiles',
  auth: true,
  roles: ['admin'],
});

createApiDoc({
  method: 'post',
  path: '/api/onboard',
  tags: ['Onboard'],
  summary: 'Submit an onboarding profile with documents',
  description: 'Public (no auth). If a draft already exists for the email, it is completed instead of creating a new row.',
  multipartBody: onboardSubmitBodySchema,
  response: z.object({ message: z.string() }),
  successStatus: 201,
  successDescription: 'Profile saved',
  auth: false,
  errors: { 400: 'Missing payload field or DB error (e.g. duplicate email)' },
});

createApiDoc({
  method: 'get',
  path: '/api/onboard/draft',
  tags: ['Onboard'],
  summary: 'Look up a job-portal draft by email',
  description: "Public (no auth). Used to pre-fill the onboarding form. Returns `found: false` if the email is missing or has no active draft.",
  query: z.object({ email: z.string().email() }),
  response: onboardDraftResponseSchema,
  successDescription: 'Lookup result',
  auth: false,
});

createApiDoc({
  method: 'post',
  path: '/api/onboard/request-access',
  tags: ['Onboard'],
  summary: 'Request admin access',
  description: 'Public (no auth). Creates a pending onboarding row with role `admin` for review. Only `admin` is accepted as role.',
  body: adminAccessRequestSchema,
  response: z.object({ message: z.string(), id: z.number().int().openapi({ example: 15 }) }),
  successStatus: 201,
  successDescription: 'Request submitted',
  auth: false,
  errors: { 400: 'Missing fields, invalid email, disallowed role, or duplicate email' },
});

createApiDoc({
  method: 'patch',
  path: '/api/onboard/{id}/approve',
  tags: ['Onboard'],
  summary: 'Approve an onboarding profile',
  description:
    'Lead/admin only. Moves the profile into the employees table. Emails the applicant an onboarding_updated notification (with their reset-password link) if that preference is enabled (see /api/notifications/preferences) — defaults to enabled since applicants can\'t change it before being approved.',
  params: z.object({ id: z.number().int() }),
  response: z.object({ id: z.number().int() }),
  successDescription: 'Approved',
  auth: true,
  roles: ['lead', 'admin'],
  errors: { 404: 'Profile not found' },
});

createApiDoc({
  method: 'patch',
  path: '/api/onboard/{id}/reject',
  tags: ['Onboard'],
  summary: 'Reject an onboarding profile',
  description: 'Lead or admin. Permanently deletes the row and its uploaded files.',
  params: z.object({ id: z.number().int() }),
  response: z.object({ message: z.string() }),
  successDescription: 'Rejected and removed',
  auth: true,
  roles: ['lead', 'admin'],
  errors: { 400: 'Reject failed', 404: 'Profile not found' },
});

createApiDoc({
  method: 'get',
  path: '/api/onboard/{id}/{type}/url',
  tags: ['Onboard'],
  summary: 'Get a signed link for an uploaded onboarding document',
  description:
    'Admin or lead. A new window can\'t send the Authorization header, so the frontend window.open()s the returned url, which carries its own short-lived token.',
  params: z.object({
    id: z.number().int(),
    type: z.string().openapi({ description: 'Upload field name, e.g. idFront or educationCertificate_0.' }),
  }),
  response: z.object({ url: z.string().url() }),
  auth: true,
  roles: ['admin', 'lead'],
  errors: { 404: 'Profile or file not found' },
});

createApiDoc({
  method: 'get',
  path: '/api/onboard/{id}/{type}',
  tags: ['Onboard'],
  summary: 'View an uploaded onboarding document',
  description: 'Streams the file inline. Access is checked by the `token` query parameter from GET /{id}/{type}/url, not the Bearer header.',
  params: z.object({
    id: z.number().int(),
    type: z.string().openapi({ description: 'Upload field name, e.g. idFront or educationCertificate_0.' }),
  }),
  query: z.object({ token: z.string() }),
  response: z.string(),
  responseContentType: 'application/octet-stream',
  successDescription: 'File content',
  auth: false,
  errors: { 404: 'File or profile not found' },
});
