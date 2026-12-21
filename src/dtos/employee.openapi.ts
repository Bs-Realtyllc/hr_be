import { z } from 'zod';
import { createApiDoc } from '../openapi/create-api-doc';
import {
  createBodySchema,
  updateBodySchema,
  employeeListQuerySchema,
  bulkCreateBodySchema,
  bulkCreateResponseSchema,
  employeeResponseSchema,
  employeeNameItemSchema,
  payrollSummarySchema,
  employeeExportRowSchema,
} from './employee.dto';

const idParam = z.object({ id: z.number().int() });

createApiDoc({
  method: 'get',
  path: '/api/employees',
  tags: ['Employees'],
  summary: 'List employees',
  description: 'Any authenticated user. By default returns everyone except terminated employees (onboarding employees are included), sorted by name. Use `status` to get inactive (terminated) employees too. Send `page` and/or `pageSize` (max 100) to get `{ data, meta }` instead of a plain array.',
  query: employeeListQuerySchema.extend({
    page: z.number().int().min(1).optional(),
    pageSize: z.number().int().min(1).max(100).optional().openapi({ description: 'Defaults to 20 when only `page` is sent.' }),
  }),
  response: z.array(employeeResponseSchema),
  successDescription: 'Employees',
  auth: true,
  errors: { 400: 'Unknown status', 403: '`inactive` or `all` requested by an employee or intern' },
});

createApiDoc({
  method: 'post',
  path: '/api/employees',
  tags: ['Employees'],
  summary: 'Create an employee',
  description: "Admin or lead. Assigns the employee ID (GITGI-001 style), seeds this year's leave balances and sends a welcome email if MAIL_HOST is configured.",
  body: createBodySchema,
  response: z.object({
    id: z.object({ id: z.number().int(), name: z.string(), email: z.string().email(), role: z.string() }),
  }),
  successStatus: 201,
  successDescription: 'Created (note: `id` currently holds the whole created employee, not a bare id)',
  auth: true,
  roles: ['admin', 'lead'],
  errors: { 400: 'Invalid body (e.g. bad manager_id, or employee_type and role disagree about intern)' },
});

createApiDoc({
  method: 'get',
  path: '/api/employees/names',
  tags: ['Employees'],
  summary: 'List employee names',
  description: 'Any authenticated user. Id and name of every non-terminated employee, sorted by name.',
  response: z.array(employeeNameItemSchema),
  successDescription: 'Names',
  auth: true,
});

createApiDoc({
  method: 'get',
  path: '/api/employees/names/staff',
  tags: ['Employees'],
  summary: 'List staff names (admin, lead, employee)',
  description: 'Any authenticated user. Id and name of every non-terminated user whose role is `admin`, `lead` or `employee` (interns excluded), sorted by name.',
  response: z.array(employeeNameItemSchema),
  successDescription: 'Names',
  auth: true,
});

createApiDoc({
  method: 'get',
  path: '/api/employees/export',
  tags: ['Employees'],
  summary: 'Export all employee records',
  description:
    'Admin or lead. Every employee (terminated included), sorted by name, with every employees-table column except password hash and 2FA secrets, plus designation, department and manager names. Used by the Team Directory "Export Report" Excel download.',
  response: z.array(employeeExportRowSchema),
  successDescription: 'Employee rows',
  auth: true,
  roles: ['admin', 'lead'],
});

createApiDoc({
  method: 'get',
  path: '/api/employees/onboarding',
  tags: ['Employees'],
  summary: 'List employees pending approval',
  description: 'Admin only. Employees whose status is `onboarding`.',
  response: z.array(employeeResponseSchema),
  successDescription: 'Pending employees',
  auth: true,
  roles: ['admin'],
});

createApiDoc({
  method: 'post',
  path: '/api/employees/bulkAdd',
  tags: ['Employees'],
  summary: 'Create employees in bulk',
  description:
    'Admin or lead. All rows are validated first and inserted in one transaction, so one bad row rejects the whole batch. Assigns employee IDs, seeds leave balances for each and sends one BCC welcome email.',
  body: bulkCreateBodySchema,
  response: bulkCreateResponseSchema,
  successStatus: 201,
  successDescription: 'Created',
  auth: true,
  roles: ['admin', 'lead'],
  errors: { 400: 'Empty list, row validation errors (one per line in the message), or a row includes manager_id / designation_id / department_id' },
});

createApiDoc({
  method: 'get',
  path: '/api/employees/{id}',
  tags: ['Employees'],
  summary: 'Get an employee',
  description: 'Any authenticated user.',
  params: idParam,
  response: employeeResponseSchema,
  successDescription: 'Employee',
  auth: true,
  errors: { 404: 'Not found' },
});

createApiDoc({
  method: 'put',
  path: '/api/employees/{id}',
  tags: ['Employees'],
  summary: 'Update an employee',
  description:
    "If designation or department changes, emails the employee an employee_updates notification if that preference is enabled (see /api/notifications/preferences). Admin or lead for most fields — partial update, department and designation are set by name (created if new). The `role` field is stricter: it's admin-only even though the rest of this endpoint is open to leads, and a caller can never change their own role — not even an admin — to prevent accidental self-lockout. `status` follows the same two rules, and can't be used on someone who is still onboarding (approve or reject them).",
  params: idParam,
  body: updateBodySchema,
  response: z.object({ success: z.boolean() }),
  successDescription: 'Updated',
  auth: true,
  roles: ['admin', 'lead'],
  errors: {
    400: 'Nothing to update, own-manager, reporting cycle, an attempt to change your own role or status, a status change on an onboarding employee, or employee_type and role disagree about intern',
    403: "Forbidden — caller isn't admin/lead, or a lead attempted to change role or status (admin-only)",
  },
});

createApiDoc({
  method: 'delete',
  path: '/api/employees/{id}',
  tags: ['Employees'],
  summary: 'Deactivate an employee',
  description: "Admin only. Sets status to `terminated` (soft delete). The employee then disappears from lists and can't log in.",
  params: idParam,
  response: z.object({ success: z.boolean() }),
  successDescription: 'Deactivated',
  auth: true,
  roles: ['admin'],
});

createApiDoc({
  method: 'get',
  path: '/api/employees/{id}/payroll-summary',
  tags: ['Employees'],
  summary: 'Current-month payroll summary',
  description: 'Admin or lead. Working days, approved leave, expected pay, and adjustments for the current month.',
  params: idParam,
  response: payrollSummarySchema,
  successDescription: 'Summary',
  auth: true,
  roles: ['admin', 'lead'],
  errors: { 404: 'Employee not found or terminated' },
});

createApiDoc({
  method: 'put',
  path: '/api/employees/{id}/approve',
  tags: ['Employees'],
  summary: 'Approve an onboarding employee',
  description: 'Admin only. Only employees with status `onboarding`. Sets status to `active`, generates a temporary password, and emails it (or logs it if MAIL_HOST is unset).',
  params: idParam,
  response: z.object({ success: z.boolean() }),
  successDescription: 'Approved',
  auth: true,
  roles: ['admin'],
  errors: { 400: 'Employee is not in onboarding status', 404: 'Not found' },
});

createApiDoc({
  method: 'put',
  path: '/api/employees/{id}/reject',
  tags: ['Employees'],
  summary: 'Reject an onboarding employee',
  description: 'Admin only. Only employees with status `onboarding`. Permanently deletes the employee row, with an optional rejection email.',
  params: idParam,
  query: z.object({
    send_mail: z.coerce.boolean().optional().openapi({ description: "Send a rejection email. Only the exact value 'true' enables it.", default: false }),
  }),
  response: z.object({ success: z.boolean() }),
  successDescription: 'Rejected and deleted',
  auth: true,
  roles: ['admin'],
  errors: { 400: 'Employee is not in onboarding status', 404: 'Not found' },
});
