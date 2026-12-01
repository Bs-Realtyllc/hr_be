import "../openapi/zod-extend";
import { z } from "zod";
import AppError from "../pkg/AppError";

const SELF_SERVICE_FIELDS = [
  "dob",
  "current_address",
  "permanent_address",
  "name",
  "gender",
  "email",
  "secondary_email",
  "phone",
  "profile_picture",
  "designation",
  "department",
  "department_id",
  "designation_id",
  "manager_id",
  "start_date",
  "work_hours",
  "github_url",
  "work_location",
  "discord_username",
  "nationality",
  "emergency_contact_name",
  "emergency_contact_relation",
  "emergency_contact_phone",
  "emergency_contact_address",
  "emergency_contact_email",
  "account_holder_name",
  "account_number",
  "account_type",
  "bank_name",
  "bank_branch_name"
] as const;

const fieldSchemas = {
  dob: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "dob must be a date in YYYY-MM-DD format"),
  current_address: z.string().max(255),
  permanent_address: z.string().max(255),
  name: z.string().min(1).max(100),
  gender: z.enum(["male", "female", "other", "prefer_not_to_say"]),
  email: z.string().email(),
  secondary_email: z.string().email(),
  phone: z
    .string()
    .regex(
      /^\+?[0-9\s-]{7,15}$/,
      "phone must be 7-15 digits, optionally starting with +",
    ),
  profile_picture: z.string().url(),
  designation: z.string().max(100),
  department: z.string().max(100),
  department_id: z.int(),
  manager_id: z.int(),
  start_date: z
    .string()
    .regex(
      /^\d{4}-\d{2}-\d{2}$/,
      "start_date must be a date in YYYY-MM-DD format",
    ),
  github_url: z.string().url(),
  discord_username: z
    .string()
    .regex(
      /^[a-z0-9_.]{2,32}$/,
      "discord_username must be 2-32 lowercase letters, numbers, _ or .",
    ),
    emergency_contact_name: z.string(),
    emergency_contact_email: z.string().email(),
    emergency_contact_address: z.string(),
    emergency_contact_phone: z
    .string()
    .regex(
      /^\+?[0-9\s-]{7,15}$/,
      "phone must be 7-15 digits, optionally starting with +",
    ),
    emergency_contact_relation: z.string(),
    nationality: z.string(),
    designation_id: z.int(),
    work_hours: z.string(),
    work_location: z.enum(["onsite", "remote", "hybrid"]),
    account_holder_name : z.string(),
    account_number: z.string(),
    account_type: z.string(),
    bank_name: z.string(),
    bank_branch_name: z.string(),


} as const;

export interface ProfileUpdateInput {
  dob?: string | null;
  address?: string | null;
}

// Mirrors fieldSchemas above: every field is independently optional/nullable
// since toUpdateInput() validates each sent field against fieldSchemas[f]
// one at a time, not as a single parsed object.
export const profileUpdateBodySchema = z
  .object(
    Object.fromEntries(SELF_SERVICE_FIELDS.map((f) => [f, fieldSchemas[f].nullable().optional()])) as {
      [K in (typeof SELF_SERVICE_FIELDS)[number]]: z.ZodOptional<z.ZodNullable<(typeof fieldSchemas)[K]>>;
    }
  )
  .openapi('ProfileUpdateInput', { description: 'Every field is optional; send only what changed.' });

export const profileResponseSchema = z
  .object({
    id: z.number().int().openapi({ example: 1 }),
    name: z.string(),
    email: z.string().email(),
    phone: z.string().nullable(),
    secondary_email: z.string().email().nullable(),
    designation_id: z.number().int().nullable(),
    designation: z.string().nullable(),
    department_id: z.number().int().nullable(),
    department: z.string().nullable(),
    manager_id: z.number().int().nullable(),
    start_date: z.string().nullable(),
    dob: z.string().nullable(),
    gender: z.enum(['male', 'female', 'other', 'prefer_not_to_say']).nullable(),
    github_url: z.string().url().nullable(),
    address: z.string().nullable(),
    discord_username: z.string().nullable(),
    panNo: z.string().nullable(),
    role: z.enum(['admin', 'lead', 'employee', 'intern']),
    status: z.string().openapi({ example: 'active' }),
    profile_picture: z.string().nullable().openapi({ description: 'Stored filename, not a URL', example: '1792056880927_ibbowzmnkwb.jpeg' }),
    id_front: z.string().nullable().openapi({ description: 'Stored filename' }),
    id_back: z.string().nullable().openapi({ description: 'Stored filename' }),
  })
  .openapi('Profile');

export const uploadResponseSchema = z.object({ filename: z.string() }).openapi('UploadResponse');

export const employeeDocumentSchema = z
  .object({
    id: z.number().int().openapi({ example: 41 }),
    empId: z.number().int().openapi({ example: 7 }),
    url: z.string().nullable().optional().openapi({
      description: 'Signed preview link valid for 15 minutes. Omitted when the document name is not a known upload type.',
      example: 'http://localhost:6002/api/profile/employee-docs/41/file?token=eyJhbGciOi...',
    }),
    name: z.string().openapi({
      description: 'Field name without the underscore, e.g. idFront, panBack, educationCertificate0, experienceLetter1, contract, otherDocument2.',
      example: 'idFront',
    }),
    filename: z.string().openapi({ example: 'idFront-1794713986605-124611939.jpeg' }),
  })
  .openapi('EmployeeDocument', { description: 'One uploaded employee document (ID, PAN, certificate, contract, ...) from employee_documents.' });

export function toUpdateInput(body: unknown): ProfileUpdateInput {
  const b = body as Record<string, any>;
  const updates: ProfileUpdateInput = {};
  SELF_SERVICE_FIELDS.forEach((f) => {
    if (b[f] !== undefined) {
      const value = b[f] === "" ? null : b[f];
      if (value !== null) {
        const result = fieldSchemas[f].safeParse(value);
        if (!result.success) {
          throw new AppError(`${f}: ${result.error.issues[0].message}`, 400);
        }
      }
      (updates as any)[f] = value;
    }
  });
  return updates;
}
