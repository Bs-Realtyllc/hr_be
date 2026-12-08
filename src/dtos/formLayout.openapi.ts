import { z } from 'zod';
import { createApiDoc } from '../openapi/create-api-doc';
import { saveBodySchema, layoutResponseSchema, FORM_LAYOUT_TYPES } from './formLayout.dto';

const typeQuery = z.object({ type: z.enum(FORM_LAYOUT_TYPES) });

createApiDoc({
  method: 'get',
  path: '/api/form-layout',
  tags: ['FormLayout'],
  summary: 'Get the configured onboarding form layout for a type',
  query: typeQuery,
  response: layoutResponseSchema,
  auth: false,
  errors: { 400: 'type must be intern or employee' },
});

createApiDoc({
  method: 'post',
  path: '/api/form-layout',
  tags: ['FormLayout'],
  summary: 'Save onboarding form layout sections',
  body: saveBodySchema,
  response: z.object({ message: z.string() }),
  auth: true,
  roles: ['admin', 'lead'],
  errors: { 400: 'Unknown section, unknown/duplicate field, or mixed types in one request' },
});

createApiDoc({
  method: 'get',
  path: '/api/form-layout/template',
  tags: ['FormLayout'],
  summary: 'Download the default contract template for a type',
  description: 'Admin-configured default contract template — interns/employees download it as the "get started" file for the Contract File Upload section.',
  query: typeQuery,
  response: z.string(),
  responseContentType: 'application/octet-stream',
  successDescription: 'The template file',
  auth: false,
  errors: { 404: 'No template configured for this type' },
});

createApiDoc({
  method: 'post',
  path: '/api/form-layout/template',
  tags: ['FormLayout'],
  summary: 'Upload the default contract template for a type',
  description: 'Multipart upload. Accepts PDF or Word documents up to 10 MB.',
  query: typeQuery,
  multipartBody: z.object({ file: z.string().openapi({ type: 'string', format: 'binary' } as any) }),
  response: z.object({ message: z.string() }),
  auth: true,
  roles: ['admin', 'lead'],
  errors: { 400: 'Template file is required, or wrong file type' },
});

createApiDoc({
  method: 'delete',
  path: '/api/form-layout/template',
  tags: ['FormLayout'],
  summary: 'Remove the default contract template for a type',
  query: typeQuery,
  response: z.object({ message: z.string() }),
  auth: true,
  roles: ['admin', 'lead'],
});
