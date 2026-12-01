import '../openapi/zod-extend';
import { z } from 'zod';

export const ONBOARD_ROLES = ['intern', 'employee', 'admin'] as const;

export const onboardProfileSchema = z
  .object({
    id: z.number().int().openapi({ example: 12 }),
    name: z.string().openapi({ example: 'Sita Sharma' }),
    email: z.string().email(),
    gender: z.string().openapi({ example: 'female' }),
    dob: z.string().nullable(),
    phone: z.string().nullable(),
    current_address: z.string().nullable(),
    emergency_contact: z.string().nullable(),
    github_url: z.string().nullable(),
    linkedin_url: z.string().nullable(),
    designation: z.string().nullable(),
    role: z.enum(ONBOARD_ROLES),
    tech_stack: z.array(z.string()).nullable(),
    previous_experience: z.string().nullable(),
    nda_path: z.string().nullable(),
    citizenship_front_path: z.string().nullable(),
    citizenship_back_path: z.string().nullable(),
    pan_path: z.string().nullable(),
    passout_certificate_path: z.string().nullable(),
    photo_path: z.string().nullable(),
    source: z.string().nullable().openapi({ description: 'Origin of a seeded draft, e.g. the job portal.' }),
    source_application_id: z.string().nullable(),
    is_active: z.boolean().openapi({ description: 'false once approved.' }),
  })
  .openapi('OnboardProfile');

export const onboardDraftSchema = z
  .object({
    name: z.string(),
    linkedin_url: z.string().nullable(),
    github_url: z.string().nullable(),
    previous_experience: z.string().nullable(),
    role: z.enum(ONBOARD_ROLES).openapi({ description: 'Used by the frontend to warn if the wrong form is being filled.' }),
  })
  .openapi('OnboardDraft', { description: 'Limited, pre-auth view of a job-portal-seeded draft.' });

export const onboardDraftResponseSchema = z
  .object({ found: z.boolean(), data: onboardDraftSchema.optional() })
  .openapi('OnboardDraftResponse');

// payload is a JSON-stringified object matching the fields collected on the onboarding
// form (name/email/role required; everything else — gender, dob, phone, addresses,
// github/linkedin, tech_stack, education_info[], previous_experience_info[] — optional).
export const onboardSubmitBodySchema = z
  .object({
    payload: z.string().openapi({
      description: 'JSON-stringified onboarding profile payload.',
      example: '{"name":"Sita Sharma","email":"sita@example.com","role":"intern"}',
    }),
    passportPhoto: z.string().optional().openapi({ type: 'string', format: 'binary' } as any),
    idFront: z.string().optional().openapi({ type: 'string', format: 'binary' } as any),
    idBack: z.string().optional().openapi({ type: 'string', format: 'binary' } as any),
    panFront: z.string().optional().openapi({ type: 'string', format: 'binary' } as any),
    panBack: z.string().optional().openapi({ type: 'string', format: 'binary' } as any),
    additionalDocument: z.string().optional().openapi({ type: 'string', format: 'binary' } as any),
    contract: z.string().optional().openapi({ type: 'string', format: 'binary', description: 'Signed NDA/contract.' } as any),
    otherDocument: z.string().optional().openapi({ type: 'string', format: 'binary', description: 'Repeat this field (same name) for multiple files.' } as any),
    educationCertificate_0: z.string().optional().openapi({ type: 'string', format: 'binary' } as any),
    educationCertificate_1: z.string().optional().openapi({ type: 'string', format: 'binary' } as any),
    educationCertificate_2: z.string().optional().openapi({ type: 'string', format: 'binary' } as any),
    educationCertificate_3: z.string().optional().openapi({ type: 'string', format: 'binary' } as any),
    experienceLetter_0: z.string().optional().openapi({ type: 'string', format: 'binary' } as any),
    experienceLetter_1: z.string().optional().openapi({ type: 'string', format: 'binary' } as any),
    experienceLetter_2: z.string().optional().openapi({ type: 'string', format: 'binary' } as any),
    experienceLetter_3: z.string().optional().openapi({ type: 'string', format: 'binary' } as any),
  })
  .openapi('OnboardSubmitRequest', {
    description: 'All files are optional; index i of educationCertificate_i / experienceLetter_i belongs to education_info[i] / previous_experience_info[i] in payload.',
  });

export const adminAccessRequestSchema = z
  .object({
    name: z.string().openapi({ example: 'Ram Thapa' }),
    email: z.string().email(),
    role: z.literal('admin'),
    gender: z.string().optional().openapi({ description: 'Defaults to prefer_not_to_say.', example: 'prefer_not_to_say' }),
  })
  .openapi('AdminAccessRequest');
