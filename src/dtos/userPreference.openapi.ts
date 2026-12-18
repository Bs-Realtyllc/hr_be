import { createApiDoc } from '../openapi/create-api-doc';
import { preferenceBodySchema, preferenceKeyParam, preferenceResponseSchema } from './userPreference.dto';

createApiDoc({
  method: 'get',
  path: '/api/preferences/{key}',
  tags: ['Preferences'],
  summary: "Get one of the signed-in user's preferences",
  description: "Known keys: 'reports.starred'. Unknown keys return 404.",
  params: preferenceKeyParam,
  response: preferenceResponseSchema,
  auth: true,
});

createApiDoc({
  method: 'put',
  path: '/api/preferences/{key}',
  tags: ['Preferences'],
  summary: "Set one of the signed-in user's preferences",
  description: "Replaces the whole value. 'reports.starred': array of up to 50 report ids (duplicates are dropped).",
  params: preferenceKeyParam,
  body: preferenceBodySchema,
  response: preferenceResponseSchema,
  auth: true,
});
