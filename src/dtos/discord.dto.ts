import '../openapi/zod-extend';
import { z } from 'zod';

export const standupSubmitBodySchema = z
  .object({
    discordName: z.string(),
    workedOn: z.string(),
    completed: z.string(),
    inProgress: z.string().optional(),
    nextUp: z.string().optional(),
    blockers: z.string().optional(),
    links: z.string().optional(),
  })
  .openapi('DiscordStandupSubmitRequest');
