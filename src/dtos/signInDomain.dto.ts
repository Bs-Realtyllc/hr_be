import { z } from 'zod';
import { bindAndValidate } from '../pkg/validation';

const addSchema = z.object({
  domain: z
    .string()
    .trim()
    .min(1, 'domain is required')
    .regex(/^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/i, 'invalid domain'),
});

export interface SignInDomainInput {
  domain: string;
}

export interface SignInDomainResponse {
  domain: string;
  employees: number;
}

export function toInput(body: unknown): SignInDomainInput {
  const parsed = bindAndValidate(addSchema, body);
  return { domain: parsed.domain.toLowerCase() };
}

export function toResponse(row: Record<string, any>): SignInDomainResponse {
  return {
    domain: row.domain,
    employees: Number(row.employees ?? 0),
  };
}

export function toResponseList(rows: Record<string, any>[]): SignInDomainResponse[] {
  return rows.map(toResponse);
}
