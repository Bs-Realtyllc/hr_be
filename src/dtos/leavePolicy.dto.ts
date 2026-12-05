import '../openapi/zod-extend';
import { z } from 'zod';
import { bindAndValidate } from '../pkg/validation';
import type { LeaveAllotment } from '../repositories/leavePolicy.repository';

const days = (label: string, example: number) =>
  z.coerce
    .number({ error: `${label} days must be a number` })
    .int(`${label} days must be a whole number`)
    .min(0, `${label} days cannot be negative`)
    .max(365, `${label} days cannot be more than 365`)
    .openapi({ example });

export const saveBodySchema = z
  .object({
    sick: days('Sick', 12),
    bereavement: days('Bereavement', 3),
    maternity: days('Maternity', 60),
    paternity: days('Paternity', 30),
  })
  .openapi('LeavePolicySaveInput', { description: 'Days per year for every leave type. All four are required.' });

export const leavePolicyResponseSchema = z
  .array(
    z.object({
      leave_type: z.enum(['sick', 'bereavement', 'maternity', 'paternity']),
      days_per_year: z.number().int().openapi({ example: 12 }),
      updated_at: z.string().datetime().nullable(),
    }),
  )
  .openapi('LeavePolicy', { description: 'One entry per leave type, always in the order sick, bereavement, maternity, paternity.' });

export function toSaveInput(body: unknown): LeaveAllotment {
  const b = body as Record<string, unknown>;
  return bindAndValidate(saveBodySchema, {
    sick: b?.sick,
    bereavement: b?.bereavement,
    maternity: b?.maternity,
    paternity: b?.paternity,
  });
}
