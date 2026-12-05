import { z } from 'zod';
import { createApiDoc } from '../openapi/create-api-doc';
import { adjustBodySchema, adjustmentSchema, adjustmentsQuerySchema, adjustResponseSchema, importBodySchema, importResponseSchema } from './leaveBalance.dto';

createApiDoc({
  method: 'get',
  path: '/api/leave-balances/adjustments',
  tags: ['Leave Balances'],
  summary: "An employee's balance adjustments this year",
  description: 'Admin only. Starting balances and manual corrections, newest first, with who made each.',
  query: adjustmentsQuerySchema,
  response: z.array(adjustmentSchema),
  auth: true,
  roles: ['admin'],
  errors: { 400: 'Unknown employee' },
});

createApiDoc({
  method: 'post',
  path: '/api/leave-balances/adjustments',
  tags: ['Leave Balances'],
  summary: 'Add or take away leave days',
  description: "Admin only. Changes this year's balance of a type that keeps one (earned monthly or yearly) by the given days, with a reason that's kept. Returns what's left today.",
  body: adjustBodySchema,
  response: adjustResponseSchema,
  auth: true,
  roles: ['admin'],
  errors: { 400: "Invalid fields, unknown employee, or a type that doesn't keep a balance" },
});

createApiDoc({
  method: 'post',
  path: '/api/leave-balances/import',
  tags: ['Leave Balances'],
  summary: 'Set starting balances',
  description:
    "Admin only. For each row, sets what the employee has left today (including this month's earning) by recording the difference from the app's figure as an adjustment. Rows that already match change nothing. All rows are saved, or none.",
  body: importBodySchema,
  response: importResponseSchema,
  auth: true,
  roles: ['admin'],
  errors: { 400: "Invalid rows, unknown employee, a type that doesn't keep a balance, or a repeated employee and type" },
});
