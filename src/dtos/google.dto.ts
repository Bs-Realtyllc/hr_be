import '../openapi/zod-extend';
import { z } from 'zod';

export const googleAuthUrlSchema = z.object({ url: z.string().url() }).openapi('GoogleAuthUrl');

export const googleStatusSchema = z
  .object({ connected: z.boolean(), webhookActive: z.boolean() })
  .openapi('GoogleStatus');

export const googleSyncResultSchema = z.object({ synced: z.number().int() }).openapi('GoogleSyncResult');
