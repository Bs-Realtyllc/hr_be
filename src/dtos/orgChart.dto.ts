import '../openapi/zod-extend';
import { z } from 'zod';

export const orgChartNodeSchema = z
  .object({
    id: z.number().int(),
    name: z.string(),
    profile_picture: z.string().nullable(),
    designation: z.string().nullable(),
    department_id: z.number().int().nullable(),
    department: z.string().nullable(),
    manager_id: z.number().int().nullable(),
    status: z.string(),
  })
  .openapi('OrgChartNode');
