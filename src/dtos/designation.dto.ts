import '../openapi/zod-extend';
import { z } from 'zod';

export const designationSchema = z.object({ id: z.number().int(), name: z.string() }).openapi('Designation');
