import { z } from 'zod';

export const REPORT_REQUEST_STATUSES = ['open', 'planned', 'done', 'declined'] as const;

export const reportRequestIdParam = z.object({ id: z.coerce.number().int().positive() });

export const createReportRequestSchema = z.object({
  title: z.string().trim().min(3, 'Title must be at least 3 characters').max(150),
  description: z.string().trim().min(10, 'Please describe the report in at least 10 characters').max(2000),
});
export type CreateReportRequestInput = z.infer<typeof createReportRequestSchema>;

export const updateReportRequestSchema = z.object({
  status: z.enum(REPORT_REQUEST_STATUSES),
});
