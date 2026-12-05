import { z } from 'zod';
import { createApiDoc } from '../openapi/create-api-doc';
import { addBodySchema, domainParamsSchema, signInDomainSchema } from './signInDomain.dto';

createApiDoc({
  method: 'get',
  path: '/api/sign-in-domains',
  tags: ['Sign-in Domains'],
  summary: 'List allowed sign-in domains',
  description: 'Admin only. Email domains whose accounts can sign in, with how many current employees use each.',
  response: z.array(signInDomainSchema),
  auth: true,
  roles: ['admin'],
});

createApiDoc({
  method: 'post',
  path: '/api/sign-in-domains',
  tags: ['Sign-in Domains'],
  summary: 'Allow a sign-in domain',
  description: 'Admin only. Accepts "company.com", "@company.com" or a full email address. Returns the updated list.',
  body: addBodySchema,
  response: z.array(signInDomainSchema),
  successStatus: 201,
  successDescription: 'Added',
  auth: true,
  roles: ['admin'],
  errors: { 400: 'Not a domain', 409: 'Already allowed' },
});

createApiDoc({
  method: 'delete',
  path: '/api/sign-in-domains/{domain}',
  tags: ['Sign-in Domains'],
  summary: 'Stop allowing a sign-in domain',
  description: "Admin only. Accounts on it can no longer sign in (existing sessions aren't ended). Refused for the last domain and for the admin's own. Returns the updated list.",
  params: domainParamsSchema,
  response: z.array(signInDomainSchema),
  auth: true,
  roles: ['admin'],
  errors: { 400: "Last domain, or the admin's own", 404: 'Not on the list' },
});
