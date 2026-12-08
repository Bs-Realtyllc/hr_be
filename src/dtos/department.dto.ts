import '../openapi/zod-extend';
import { z } from 'zod';

export const departmentSchema = z.object({ id: z.number().int(), name: z.string() }).openapi('Department');
