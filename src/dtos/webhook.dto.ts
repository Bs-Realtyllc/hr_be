import '../openapi/zod-extend';
import { z } from 'zod';

export const monthEndReportResponseSchema = z
  .object({ description: z.string().openapi({ example: 'sucessfully send data to n8n webhook' }) })
  .openapi('MonthEndReportResponse');
