import { z } from 'zod';
import { createApiDoc } from '../openapi/create-api-doc';
import {
  createBodySchema,
  updateBodySchema,
  projectResponseSchema,
  moduleResponseSchema,
  assignmentResponseSchema,
  assignmentBodySchema,
  createModuleBodySchema,
  updateModuleBodySchema,
  moduleMemberBodySchema,
  serviceBodySchema,
  todoResponseSchema,
  todoCreateBodySchema,
  todoUpdateBodySchema,
  todoToggleBodySchema,
  todoSummaryResponseSchema,
} from './project.dto';

const idParam = z.object({ id: z.number().int() });

createApiDoc({
  method: 'get',
  path: '/api/projects/by-employee/{empId}',
  tags: ['Projects'],
  summary: 'Projects an employee is assigned to (with role and modules)',
  params: z.object({ empId: z.number().int() }),
  response: z.array(projectResponseSchema),
  successDescription: 'Array of projects',
  auth: true,
});

createApiDoc({
  method: 'get',
  path: '/api/projects',
  tags: ['Projects'],
  summary: 'List all projects',
  query: z.object({ status: z.enum(['active', 'archived', 'on_hold']).optional() }),
  response: z.array(projectResponseSchema),
  successDescription: 'Array of projects',
  auth: true,
});

createApiDoc({
  method: 'post',
  path: '/api/projects',
  tags: ['Projects'],
  summary: 'Create a project',
  description:
    "code is optional — if omitted, it's auto-derived from name (mirrors how Jira suggests a project key) and guaranteed unique. If supplied, it must itself be unique or the request is rejected rather than silently modified. Immutable once set.",
  body: createBodySchema,
  response: z.object({ id: z.number().int() }),
  successStatus: 201,
  successDescription: 'Created',
  auth: true,
  roles: ['admin'],
  errors: { 400: 'An explicitly supplied code is already in use' },
});

createApiDoc({
  method: 'put',
  path: '/api/projects/{id}',
  tags: ['Projects'],
  summary: 'Update project',
  params: idParam,
  body: updateBodySchema,
  response: z.object({ success: z.boolean() }),
  successDescription: 'Updated',
  auth: true,
  roles: ['admin'],
  errors: { 400: 'Nothing to update' },
});

createApiDoc({
  method: 'delete',
  path: '/api/projects/{id}',
  tags: ['Projects'],
  summary: 'Delete a project',
  params: idParam,
  response: z.object({ success: z.boolean() }),
  auth: true,
  roles: ['admin'],
});

createApiDoc({
  method: 'get',
  path: '/api/projects/{id}/assignments',
  tags: ['Projects'],
  summary: 'Get team assignments for a project',
  params: idParam,
  response: z.array(assignmentResponseSchema),
  successDescription: 'Array of assignments',
  auth: true,
});

createApiDoc({
  method: 'post',
  path: '/api/projects/{id}/assignments',
  tags: ['Projects'],
  summary: 'Assign an employee to a project',
  description: 'Upserts — re-assigning the same employee updates their role. Requires a project admin or global HR admin/lead.',
  params: idParam,
  body: assignmentBodySchema,
  response: z.object({ success: z.boolean() }),
  successStatus: 201,
  successDescription: 'Assigned',
  auth: true,
  errors: { 403: 'Not a project admin and not a global HR admin/lead' },
});

createApiDoc({
  method: 'delete',
  path: '/api/projects/{id}/assignments/{empId}',
  tags: ['Projects'],
  summary: 'Remove an employee from a project',
  description: 'Requires a project admin or global HR admin/lead.',
  params: z.object({ id: z.number().int(), empId: z.number().int() }),
  response: z.object({ success: z.boolean() }),
  successDescription: 'Removed',
  auth: true,
  errors: { 403: 'Not a project admin and not a global HR admin/lead' },
});

createApiDoc({
  method: 'get',
  path: '/api/projects/{id}/modules',
  tags: ['Projects'],
  summary: 'Get modules for a project',
  params: idParam,
  response: z.array(moduleResponseSchema),
  successDescription: 'Array of modules',
  auth: true,
});

createApiDoc({
  method: 'post',
  path: '/api/projects/{id}/modules',
  tags: ['Projects'],
  summary: 'Create a module in a project',
  description: 'Requires a project admin or global HR admin/lead.',
  params: idParam,
  body: createModuleBodySchema,
  response: z.object({ id: z.number().int() }),
  successStatus: 201,
  successDescription: 'Created',
  auth: true,
  errors: { 403: 'Not a project admin and not a global HR admin/lead' },
});

createApiDoc({
  method: 'put',
  path: '/api/projects/{id}/modules/{mid}',
  tags: ['Projects'],
  summary: 'Update a module',
  description: 'Fields are updated only if provided (COALESCE against existing values). Requires a project admin or global HR admin/lead.',
  params: z.object({ id: z.number().int(), mid: z.number().int() }),
  body: updateModuleBodySchema,
  response: z.object({ success: z.boolean() }),
  successDescription: 'Updated',
  auth: true,
  errors: { 403: 'Not a project admin and not a global HR admin/lead' },
});

createApiDoc({
  method: 'get',
  path: '/api/projects/{id}/modules/{mid}/members',
  tags: ['Projects'],
  summary: "List a module's members",
  params: z.object({ id: z.number().int(), mid: z.number().int() }),
  response: z.array(z.unknown()),
  successDescription: 'Array of module members',
  auth: true,
});

createApiDoc({
  method: 'post',
  path: '/api/projects/{id}/modules/{mid}/members',
  tags: ['Projects'],
  summary: 'Add a member to a module',
  description: 'Requires a project admin or global HR admin/lead.',
  params: z.object({ id: z.number().int(), mid: z.number().int() }),
  body: moduleMemberBodySchema,
  response: z.object({ success: z.boolean() }),
  successStatus: 201,
  successDescription: 'Added',
  auth: true,
  errors: { 403: 'Not a project admin and not a global HR admin/lead' },
});

createApiDoc({
  method: 'delete',
  path: '/api/projects/{id}/modules/{mid}/members/{empId}',
  tags: ['Projects'],
  summary: 'Remove a member from a module',
  description: 'Requires a project admin or global HR admin/lead.',
  params: z.object({ id: z.number().int(), mid: z.number().int(), empId: z.number().int() }),
  response: z.object({ success: z.boolean() }),
  successDescription: 'Removed',
  auth: true,
  errors: { 403: 'Not a project admin and not a global HR admin/lead' },
});

createApiDoc({
  method: 'get',
  path: '/api/projects/{id}/services',
  tags: ['Projects'],
  summary: 'List linked service keys for a project',
  params: idParam,
  response: z.array(z.string()),
  successDescription: 'Array of service keys',
  auth: false,
});

createApiDoc({
  method: 'post',
  path: '/api/projects/{id}/services',
  tags: ['Projects'],
  summary: 'Link a service to a project',
  params: idParam,
  body: serviceBodySchema,
  response: z.object({ success: z.boolean() }),
  successStatus: 201,
  successDescription: 'Linked (idempotent)',
  auth: false,
  errors: { 400: 'service_key required' },
});

createApiDoc({
  method: 'delete',
  path: '/api/projects/{id}/services/{serviceKey}',
  tags: ['Projects'],
  summary: 'Unlink a service from a project',
  params: z.object({ id: z.number().int(), serviceKey: z.string() }),
  response: z.object({ success: z.boolean() }),
  successDescription: 'Unlinked',
  auth: false,
});

createApiDoc({
  method: 'get',
  path: '/api/projects/{id}/todos',
  tags: ['Projects'],
  summary: 'List todos for a project',
  params: idParam,
  response: z.array(todoResponseSchema),
  auth: true,
});

createApiDoc({
  method: 'get',
  path: '/api/projects/{id}/todos/summary',
  tags: ['Projects'],
  summary: 'Todo completion summary for a project',
  params: idParam,
  response: todoSummaryResponseSchema,
  auth: true,
});

createApiDoc({
  method: 'post',
  path: '/api/projects/{id}/todos',
  tags: ['Projects'],
  summary: 'Create a todo',
  params: idParam,
  body: todoCreateBodySchema,
  response: z.object({ id: z.number().int() }),
  successStatus: 201,
  auth: true,
  roles: ['admin'],
  errors: { 400: 'title is required' },
});

createApiDoc({
  method: 'put',
  path: '/api/projects/{id}/todos/{tid}',
  tags: ['Projects'],
  summary: 'Update a todo',
  params: z.object({ id: z.number().int(), tid: z.number().int() }),
  body: todoUpdateBodySchema,
  response: z.object({ success: z.boolean() }),
  auth: true,
  roles: ['admin'],
});

createApiDoc({
  method: 'patch',
  path: '/api/projects/{id}/todos/{tid}/toggle',
  tags: ['Projects'],
  summary: 'Toggle a todo complete/incomplete',
  params: z.object({ id: z.number().int(), tid: z.number().int() }),
  body: todoToggleBodySchema,
  response: z.object({ success: z.boolean() }),
  auth: true,
  roles: ['admin'],
  errors: { 400: 'is_complete is required' },
});

createApiDoc({
  method: 'delete',
  path: '/api/projects/{id}/todos/{tid}',
  tags: ['Projects'],
  summary: 'Delete a todo',
  params: z.object({ id: z.number().int(), tid: z.number().int() }),
  response: z.object({ success: z.boolean() }),
  auth: true,
  roles: ['admin'],
});
