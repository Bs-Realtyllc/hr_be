import { z } from 'zod';
import { createApiDoc } from '../openapi/create-api-doc';
import {
  salarySchema,
  passwordResetBodySchema,
  taxProfileSchema,
  payrollEmployeeSchema,
  payrollSummaryRowSchema,
  payrollAdjustmentSchema,
  yearEndBonusResponseSchema,
  payrollTaxRowSchema,
  financialReportRowSchema,
} from './payroll.dto';

const idParam = z.object({ id: z.number().int() });

createApiDoc({
  method: 'get',
  path: '/api/payroll',
  tags: ['Payroll'],
  summary: 'List payroll data',
  description: 'Admins/leads see all active employees; other roles see only their own record.',
  response: z.array(payrollEmployeeSchema),
  auth: true,
});

createApiDoc({
  method: 'get',
  path: '/api/payroll/summary',
  tags: ['Payroll'],
  summary: 'Current-month pay summary per employee',
  description: 'Admins/leads see all active employees; other roles see only their own record.',
  response: z.array(payrollSummaryRowSchema),
  auth: true,
});

createApiDoc({
  method: 'get',
  path: '/api/payroll/financial-report',
  tags: ['Payroll'],
  summary: 'Financial report (pay, overtime, deductions, tax) for one month',
  description: 'Admins/leads see all active employees (optionally filtered by employee_id); other roles see only their own record.',
  query: z.object({
    employee_id: z.number().int().optional().openapi({ description: 'Admin/lead only.' }),
    year: z.number().int().optional().openapi({ description: 'Defaults to the current year.' }),
    month: z.number().int().min(1).max(12).optional().openapi({ description: 'Defaults to the current month.' }),
  }),
  response: z.object({ year: z.number().int(), month: z.number().int(), report: z.array(financialReportRowSchema) }),
  auth: true,
});

createApiDoc({
  method: 'get',
  path: '/api/payroll/adjustments',
  tags: ['Payroll'],
  summary: 'List payroll adjustments (overtime pay, leave deductions/bonuses)',
  description: 'Admins/leads see everyone (optionally filtered by employee_id); other roles see only their own.',
  query: z.object({
    employee_id: z.number().int().optional().openapi({ description: 'Admin/lead only.' }),
    year: z.number().int().optional(),
    month: z.number().int().min(1).max(12).optional(),
  }),
  response: z.array(payrollAdjustmentSchema),
  auth: true,
});

createApiDoc({
  method: 'post',
  path: '/api/payroll/year-end-bonus',
  tags: ['Payroll'],
  summary: 'Run the year-end unused-leave bonus for every eligible employee',
  description:
    'Admin only. Skips employees with no salary set, no remaining leave balance, or who already have a bonus adjustment for the given year. Creates one leave_bonus payroll adjustment per processed employee.',
  body: z.object({ year: z.coerce.number().int().optional().openapi({ description: 'Defaults to the current year.' }) }),
  response: yearEndBonusResponseSchema,
  auth: true,
  roles: ['admin'],
});

createApiDoc({
  method: 'put',
  path: '/api/payroll/{id}/salary',
  tags: ['Payroll'],
  summary: "Update an employee's salary and pay frequency",
  description: "Admin only. When setting a non-null salary, emails the employee an employee_updates notification if that preference is enabled (see /api/notifications/preferences).",
  params: idParam,
  body: salarySchema,
  response: z.object({ message: z.string() }),
  successDescription: 'Updated',
  auth: true,
  roles: ['admin'],
});

createApiDoc({
  method: 'put',
  path: '/api/payroll/{id}/reset-password',
  tags: ['Payroll'],
  summary: 'Admin-initiated password reset for an employee',
  description: 'Admin only.',
  params: idParam,
  body: passwordResetBodySchema,
  response: z.object({ message: z.string() }),
  successDescription: 'Reset',
  auth: true,
  roles: ['admin'],
  errors: { 400: 'Password too short' },
});

createApiDoc({
  method: 'get',
  path: '/api/payroll/taxes',
  tags: ['Payroll'],
  summary: 'List payroll tax profiles with estimated tax computed from salary',
  description: "Admins/leads see all active employees; other roles see only their own record. Tax is a simplified estimate based on Nepal's individual income tax slabs (NPR), not a substitute for a real tax engine.",
  query: z.object({
    month: z.number().int().min(1).max(12).optional().openapi({ description: 'Defaults to the current month.' }),
    year: z.number().int().optional().openapi({ description: 'Defaults to the current year.' }),
  }),
  response: z.array(payrollTaxRowSchema),
  successDescription: 'Array of tax records',
  auth: true,
});

createApiDoc({
  method: 'put',
  path: '/api/payroll/{id}/tax-profile',
  tags: ['Payroll'],
  summary: "Override an employee's pay/tax amount for one month",
  description: 'Admin only. Upserts on (employee_id, month, year).',
  params: idParam,
  body: taxProfileSchema,
  response: z.object({ message: z.string() }),
  successDescription: 'Updated',
  auth: true,
  roles: ['admin'],
  errors: { 400: 'month and year are required' },
});
