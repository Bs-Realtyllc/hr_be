import '../openapi/zod-extend';
import { z } from 'zod';

export const dashboardStatsSchema = z
  .object({
    total_active: z.number().int(),
    on_leave_today: z.number().int(),
    present_today: z.number().int(),
    new_hires_month: z.number().int(),
    pending_leaves: z.number().int(),
    standups_today: z.number().int(),
    active_projects: z.number().int(),
  })
  .openapi('DashboardStats');

export const trendPointSchema = z
  .object({ date: z.string(), count: z.number().int() })
  .openapi('TrendPoint');
