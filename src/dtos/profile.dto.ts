import "../openapi/zod-extend";
import { z } from "zod";
import AppError from "../pkg/AppError";

// Max lengths match the column sizes in drizzle/schema.ts (employees table),
// so an over-long value is a 400 here instead of a DB error (500).
const text = (max: number) => z.string().trim().max(max, `must be at most ${max} characters`);
const email = (max = 150) => text(max).pipe(z.email("must be a valid email address"));
const url = (max = 255) => text(max).pipe(z.url("must be a valid URL"));
const date = (field: string) => z.iso.date(`${field} must be a date in YYYY-MM-DD format`);
const phone = z
  .string()
  .trim()
  .regex(/^\+?[0-9\s-]{7,15}$/, "phone must be 7-15 digits, optionally starting with +");
const id = z.int("must be an integer").positive("must be a positive integer");

const fieldSchemas = {
  dob: date("dob").refine(
  (val) => new Date(val) <= new Date(), "cannot be in the future"),
  current_address: text(60),
  permanent_address: text(60),
  name: text(100).min(2, "must have atleast 2 characters").regex(/^[a-zA-Z\s]*$/, "cannot contain numbers or special characters"),
  gender: z.enum(["male", "female", "other", "prefer_not_to_say"]),
  email: email(),
  secondary_email: email(),
  phone,
  profile_picture: url(),
  designation: text(100),
  department: text(100),
  department_id: id,
  designation_id: id,
  manager_id: id,
  start_date: date("start_date"),
  work_hours: text(50),
  github_url: url(),
  work_location: z.enum(["onsite", "remote", "hybrid"]),
  // Discord usernames are lowercase; the frontend input doesn't enforce it.
  discord_username: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9_.]{2,32}$/, "discord_username must be 2-32 lowercase letters, numbers, _ or ."),
  nationality: text(40),
  emergency_contact_name: text(150),
  emergency_contact_relation: text(30),
  emergency_contact_phone: phone,
  emergency_contact_address: text(60),
  emergency_contact_email: email(),
  account_holder_name: text(100),
  account_number: text(50),
  account_type: text(50),
  bank_name: text(50),
  bank_branch_name: text(50),
  employee_id: z.string().trim().max(20, 'Employee ID can be of maximum 20 characters'),
} as const;

type ProfileField = keyof typeof fieldSchemas;
const SELF_SERVICE_FIELDS = Object.keys(fieldSchemas) as ProfileField[];

// NOT NULL columns: "" / null must be rejected instead of clearing them.
const REQUIRED_FIELDS = new Set<ProfileField>(["name", "email"]);
const ID_FIELDS = new Set<ProfileField>(["department_id", "designation_id", "manager_id"]);

export type ProfileUpdateInput = {
  [K in ProfileField]?: z.output<(typeof fieldSchemas)[K]> | null;
};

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
    employee_id: z.string(),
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
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new AppError("Request body must be a JSON object", 400);
  }
  const b = body as Record<string, unknown>;
  const updates: Record<string, unknown> = {};

  for (const f of SELF_SERVICE_FIELDS) {
    if (b[f] === undefined) continue;

    // "" or null clears an optional field. The frontend sends Number("") = 0
    // for an unselected department/designation/manager, so 0 also clears an ID.
    const raw =
      (typeof b[f] === "string" && (b[f] as string).trim() === "") || (ID_FIELDS.has(f) && b[f] === 0)
        ? null
        : b[f];
    if (raw === null) {
      if (REQUIRED_FIELDS.has(f)) throw new AppError(`${f}: cannot be empty`, 400);
      updates[f] = null;
      continue;
    }

    const result = fieldSchemas[f].safeParse(raw);
    if (!result.success) {
      throw new AppError(`${f}: ${result.error.issues[0].message}`, 400);
    }
    // Store the parsed value (trimmed etc.), not the raw input.
    updates[f] = result.data;
  }

  return updates as ProfileUpdateInput;
}
