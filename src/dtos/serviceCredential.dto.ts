import '../openapi/zod-extend';
import { z } from 'zod';
import { bindAndValidate } from '../pkg/validation';

export const saveBodySchema = z
  .object({
    service_name: z.string().trim().min(1, 'service_name is required'),
    username: z.string().optional(),
    password: z.string().optional().openapi({ description: 'Left unchanged if omitted/blank.' }),
    notes: z.string().optional(),
  })
  .openapi('ServiceCredentialInput');

export const serviceCredentialResponseSchema = z
  .object({
    service_name: z.string(),
    username: z.string().nullable(),
    notes: z.string().nullable(),
    updated_at: z.string().datetime(),
  })
  .openapi('ServiceCredential', { description: 'Never includes the stored password.' });

export interface ServiceCredentialSaveInput {
  service_name: string;
  username: string;
  password: string;
  notes: string;
}

export function toSaveInput(body: unknown): ServiceCredentialSaveInput {
  const parsed = bindAndValidate(saveBodySchema, body);
  return {
    service_name: parsed.service_name,
    username: parsed.username || '',
    password: parsed.password || '',
    notes: parsed.notes || '',
  };
}

export interface ServiceCredentialResponse {
  service_name: string;
  username: string | null;
  notes: string | null;
  updated_at: Date;
}
