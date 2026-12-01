import { z } from 'zod';
import { type RouteConfig } from '@asteasolutions/zod-to-openapi';

import { registry } from './registry';
import { ErrorResponseSchema } from './responses';

type HttpMethod = 'get' | 'post' | 'put' | 'patch' | 'delete';

interface CreateApiDocOptions {
  /** HTTP method of the endpoint. */
  method: HttpMethod;

  /** OpenAPI path, e.g. /api/leaves/{id}/approve. */
  path: string;

  /** Swagger tags used to group endpoints (match the module name, e.g. "Leaves"). */
  tags: string[];

  /** Short summary displayed in Swagger UI. */
  summary: string;

  /** Optional detailed endpoint description. */
  description?: string;

  /** JSON request body schema. */
  body?: z.ZodTypeAny;

  /** Multipart form-data request body schema, for file uploads. */
  multipartBody?: z.ZodTypeAny;

  /** Query parameter schema. */
  query?: z.ZodTypeAny;

  /** Path parameter schema. */
  params?: z.ZodTypeAny;

  /** Successful response body schema. */
  response?: z.ZodTypeAny;

  /** Media type of the success body. Defaults to application/json. */
  responseContentType?: string;

  /** HTTP status code for successful response. Defaults to 200. */
  successStatus?: number;

  /** Description of successful response. */
  successDescription?: string;

  /**
   * Whether the endpoint requires `authenticate` (a Bearer token).
   * Defaults to true — set to false for public endpoints (e.g. onboarding form submission).
   */
  auth?: boolean;

  /**
   * Roles allowed through `requireRole(...)`, if the route has that middleware. Adds a 403
   * documenting which roles are rejected. Omit for routes with no role restriction.
   */
  roles?: string[];

  /**
   * Additional endpoint-specific error responses, keyed by status code.
   *
   * Example: { 404: 'Employee not found', 409: 'Already exists' }
   */
  errors?: Record<number, string>;
}

/**
 * Registers one API endpoint in the shared OpenAPI registry.
 *
 * Fills in the 401 (if `auth`) and 403 (if `roles`) responses from the same prose hr_be's
 * legacy swagger.ts already used, so every migrated endpoint stays consistent without
 * repeating that text at each call site.
 */
export function createApiDoc({
  method,
  path,
  tags,
  summary,
  description,

  body,
  multipartBody,
  query,
  params,

  response,
  responseContentType = 'application/json',

  successStatus = 200,
  successDescription = 'Request successful',

  auth = true,
  roles,

  errors = {},
}: CreateApiDocOptions): void {
  const responses: RouteConfig['responses'] = {
    [String(successStatus)]: {
      description: successDescription,
      ...(response && {
        content: {
          [responseContentType]: { schema: response },
        },
      }),
    },
  };

  if (auth) {
    responses['401'] = {
      description: 'Missing or invalid Bearer token',
      content: { 'application/json': { schema: ErrorResponseSchema } },
    };
  }

  if (roles && roles.length > 0) {
    responses['403'] = {
      description: `Caller's role is not allowed (requires: ${roles.join(', ')})`,
      content: { 'application/json': { schema: ErrorResponseSchema } },
    };
  }

  for (const [status, errorDescription] of Object.entries(errors)) {
    responses[status] = {
      description: errorDescription,
      content: { 'application/json': { schema: ErrorResponseSchema } },
    };
  }

  const requestConfig = (
    body || multipartBody || query || params
      ? {
          ...(body && {
            body: { content: { 'application/json': { schema: body } } },
          }),
          ...(multipartBody && {
            body: { content: { 'multipart/form-data': { schema: multipartBody } } },
          }),
          ...(query && { query }),
          ...(params && { params }),
        }
      : undefined
  ) as unknown as RouteConfig['request'];

  registry.registerPath({
    method,
    path,
    tags,
    summary,
    ...(description && { description }),
    ...(auth && { security: [{ bearerAuth: [] }] }),
    ...(requestConfig && { request: requestConfig }),
    responses,
  });
}
