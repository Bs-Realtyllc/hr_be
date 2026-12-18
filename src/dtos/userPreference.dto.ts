import '../openapi/zod-extend';
import { z } from 'zod';

/**
 * Every preference key that may be stored, with the shape of its value.
 * A key not listed here is rejected — add it here (and to the docs) to start using it.
 */
export const PREFERENCE_SCHEMAS = {
  // Report ids starred on the Reports hub, in the order they were starred.
  'reports.starred': z.array(z.string().min(1).max(64)).max(50)
    .transform(ids => [...new Set(ids)]),
} as const;

export type PreferenceKey = keyof typeof PREFERENCE_SCHEMAS;

export const preferenceKeyParam = z.object({
  key: z.enum(Object.keys(PREFERENCE_SCHEMAS) as [PreferenceKey, ...PreferenceKey[]]),
});

export const preferenceBodySchema = z.object({
  value: z.unknown().openapi({ description: "Shape depends on the key — 'reports.starred' takes an array of report ids." }),
});

export const preferenceResponseSchema = z.object({
  key: z.string(),
  value: z.unknown().openapi({ description: 'null when the user has never set this key.' }),
}).openapi('UserPreference');
