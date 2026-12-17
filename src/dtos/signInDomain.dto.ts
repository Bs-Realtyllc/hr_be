import '../openapi/zod-extend';
import { z } from 'zod';
import { bindAndValidate } from '../pkg/validation';

// A hostname like "gitgi.com" or "student.ioepc.edu.np": labels of letters, digits and
// hyphens, at least one dot. A pasted "@gitgi.com" or "name@gitgi.com" is accepted too.
const DOMAIN = /^(?=.{3,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;

export const domainSchema = z
  .string()
  .trim()
  .toLowerCase()
  .transform((s) => s.slice(s.lastIndexOf('@') + 1))
  .refine((s) => DOMAIN.test(s), 'Enter a domain like company.com');

export const addBodySchema = z
  .object({ domain: domainSchema.openapi({ example: 'gitgi.com' }) })
  .openapi('SignInDomainAddRequest');

export const domainParamsSchema = z.object({ domain: z.string().openapi({ example: 'gitgi.com' }) });

export const signInDomainSchema = z
  .object({
    domain: z.string(),
    employees: z.number().int().openapi({ description: 'Current (not terminated) employees whose email is on this domain.' }),
  })
  .openapi('SignInDomain');

export const toAddInput = (body: unknown) => bindAndValidate(addBodySchema, body).domain;
export const toDomainParam = (raw: unknown) => bindAndValidate(domainSchema, raw);
