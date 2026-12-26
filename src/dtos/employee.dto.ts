import { z } from 'zod';
import AppError from '../pkg/AppError';
import { bindAndValidate, optionalNullable } from '../pkg/validation';

const ROLES = ['admin', 'lead', 'employee', 'intern'] as const;
const GENDERS = ['male', 'female', 'other', 'prefer_not_to_say'] as const;

/** `intern` always goes with role `intern`; everyone else is full-time or part-time. */
export const EMPLOYEE_TYPES = ['full-time', 'part-time', 'intern'] as const;
const employeeTypeSchema = z.enum(EMPLOYEE_TYPES);

/** Where an internship stands; 'converted' = became an employee. */
export const INTERNSHIP_STATUSES = ['active', 'completed', 'converted', 'terminated'] as const;
export type InternshipStatus = (typeof INTERNSHIP_STATUSES)[number];
/** Internship length when none is set. */
export const DEFAULT_INTERNSHIP_DAYS = 90;

// active = everyone except terminated employees; inactive = terminated only.
const employeeListQuerySchema = z.object({
  status: z.enum(['active', 'inactive', 'all']).default('active'),
});

const emailField = z.string().trim().email('must be a valid email address');
const dateField = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'must be a date in YYYY-MM-DD format');
const urlField = z.string().trim().url('must be a valid URL');

const employeeFields = {
  name: z.string().trim().min(1),
  email: emailField,
  secondary_email: emailField.nullable(),
  discord_username: z.string().trim().nullable(),
  designation: z.string().trim().nullable(),
  department: z.string().trim().nullable(),
  manager_id: z.coerce.number().int().positive().nullable(),
  start_date: dateField.nullable(),
  role: z.enum(ROLES),
  status: z.enum(['onboarding', 'active', 'inactive']),
  gender: z.enum(GENDERS).nullable(),
  dob: dateField.nullable(),
  address: z.string().trim().nullable(),
  panNo: z.string().trim().nullable(),
  github_url: urlField.nullable(),
  education_level: z.string().trim().nullable(),
  institution_name: z.string().trim().nullable(),
  field_of_study: z.string().trim().nullable(),
  graduation_date: dateField.nullable(),
  previous_experience: z.string().trim().nullable(),
  areas_of_interest: z.string().trim().nullable(),
  linkedin_url: urlField.nullable(),
  portfolio_url: urlField.nullable(),
  internship_days: z.coerce.number().int().min(1).max(730).nullable(),
  internship_status: z.enum(INTERNSHIP_STATUSES).nullable(),
};

const ONBOARDING_FIELDS = {
  gender: optionalNullable(employeeFields.gender),
  education_level: optionalNullable(employeeFields.education_level),
  institution_name: optionalNullable(employeeFields.institution_name),
  field_of_study: optionalNullable(employeeFields.field_of_study),
  graduation_date: optionalNullable(employeeFields.graduation_date),
  previous_experience: optionalNullable(employeeFields.previous_experience),
  areas_of_interest: optionalNullable(employeeFields.areas_of_interest),
  linkedin_url: optionalNullable(employeeFields.linkedin_url),
  portfolio_url: optionalNullable(employeeFields.portfolio_url),
};

const createBodySchema = z.object({
  name: employeeFields.name,
  email: employeeFields.email,
  secondary_email: optionalNullable(employeeFields.secondary_email),
  discord_username: optionalNullable(employeeFields.discord_username),
  designation: optionalNullable(employeeFields.designation),
  department: optionalNullable(employeeFields.department),
  manager_id: optionalNullable(employeeFields.manager_id),
  start_date: optionalNullable(employeeFields.start_date),
  role: optionalNullable(employeeFields.role),
  status: optionalNullable(employeeFields.status),
  employee_type: optionalNullable(employeeTypeSchema),
  /** Interns only; ignored for other roles. */
  internship_days: optionalNullable(employeeFields.internship_days),
  dob: optionalNullable(employeeFields.dob),
  address: optionalNullable(employeeFields.address),
  panNo: optionalNullable(employeeFields.panNo),
  github_url: optionalNullable(employeeFields.github_url),
  ...ONBOARDING_FIELDS,
});

// ── Bulk add: one spreadsheet row = the single "Add Employee" form ──
// Same fields and the same required ones as the form. Role comes from the
// employment type (intern → intern, else employee), as in the form, so a
// bulk file can't create admins or leads. Department and job title must name
// existing ones; the manager is given by their work email.
export const BULK_MAX_ROWS = 500;
const BULK_STATUSES = ['onboarding', 'active', 'inactive'] as const;

const realDate = dateField.refine((value) => {
  const [y, m, d] = value.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}, 'must be a real date in YYYY-MM-DD format');

const blankToUndefined = (value: unknown) =>
  typeof value === 'string' && value.trim() === '' ? undefined : value;

const bulkRowSchema = z
  .object({
    name: z.string().trim().min(1, 'is required'),
    email: emailField.transform((email) => email.toLowerCase()),
    start_date: realDate,
    department: z.string().trim().min(1, 'is required'),
    designation: z.string().trim().min(1, 'is required'),
    employee_type: employeeTypeSchema,
    status: z.enum(BULK_STATUSES),
    manager_email: z.preprocess(
      blankToUndefined,
      emailField.transform((email) => email.toLowerCase()).optional(),
    ),
  })
  .strict();

export type BulkEmployeeRow = z.infer<typeof bulkRowSchema>;

/** "email must be a valid email address", "start_date is required", "address is not a column you can import". */
function describeBulkIssues(row: unknown, error: z.ZodError): string {
  const record = (row ?? {}) as Record<string, unknown>;
  return error.issues
    .map((issue) => {
      if (issue.code === 'unrecognized_keys') {
        return issue.keys.map((key) => `${key} is not a column you can import`).join('; ');
      }
      const field = String(issue.path[0] ?? 'row');
      const value = record[field];
      if (value === undefined || value === null || (typeof value === 'string' && value.trim() === '')) {
        return `${field} is required`;
      }
      if (issue.code === 'invalid_value' && 'values' in issue) {
        return `${field} must be one of ${(issue.values as unknown[]).join(', ')}`;
      }
      return `${field} ${issue.message}`;
    })
    .join('; ');
}

/**
 * Validates every row of POST /employees/bulkAdd. Errors name spreadsheet
 * rows (row 1 is the header), all at once, so HR can fix the file in one go.
 */
export function toBulkCreateInput(body: unknown): BulkEmployeeRow[] {
  const rows = (body as { employeesToAdd?: unknown } | null)?.employeesToAdd;
  if (!Array.isArray(rows) || rows.length === 0) throw new AppError('No rows to add employee', 400);
  if (rows.length > BULK_MAX_ROWS) {
    throw new AppError(`At most ${BULK_MAX_ROWS} employees can be added at once`, 400);
  }

  const problems: string[] = [];
  const parsed: BulkEmployeeRow[] = [];
  rows.forEach((row, index) => {
    const result = bulkRowSchema.safeParse(row);
    if (result.success) parsed.push(result.data);
    else problems.push(`Row ${index + 2}: ${describeBulkIssues(row, result.error)}`);
  });
  if (problems.length) throw new AppError(`Validation failed:\n${problems.join('\n')}`, 400);
  return parsed;
}

const updateBodySchema = z.object({
  name: optionalNullable(employeeFields.name),
  secondary_email: optionalNullable(employeeFields.secondary_email),
  discord_username: optionalNullable(employeeFields.discord_username),
  designation: optionalNullable(employeeFields.designation),
  department: optionalNullable(employeeFields.department),
  manager_id: optionalNullable(employeeFields.manager_id),
  start_date: optionalNullable(employeeFields.start_date),
  role: optionalNullable(employeeFields.role),
  employee_type: employeeTypeSchema.optional(),
  internship_days: optionalNullable(employeeFields.internship_days),
  internship_status: optionalNullable(employeeFields.internship_status),
  status: z.enum(['active', 'inactive']).optional(),
  dob: optionalNullable(employeeFields.dob),
  address: optionalNullable(employeeFields.address),
  panNo: optionalNullable(employeeFields.panNo),
  github_url: optionalNullable(employeeFields.github_url),
  ...ONBOARDING_FIELDS,
});
const UPDATE_FIELD_NAMES = Object.keys(updateBodySchema.shape) as (keyof EmployeeUpdateInput)[];

export interface OnboardingProfileFields {
  gender: (typeof GENDERS)[number] | null;
  education_level: string | null;
  institution_name: string | null;
  field_of_study: string | null;
  graduation_date: string | null;
  previous_experience: string | null;
  areas_of_interest: string | null;
  linkedin_url: string | null;
  portfolio_url: string | null;
}

export interface EmployeeCreateInput extends OnboardingProfileFields {
  name: string;
  email: string;
  secondary_email: string | null;
  discord_username: string | null;
  designation: string | null;
  department: string | null;
  manager_id: number | null;
  start_date: string | null;
  role: (typeof ROLES)[number];
  status: 'onboarding' | 'active' | 'terminated';
  employee_type: 'full-time' | 'part-time';
  internship_days: number | null;
  internship_status: InternshipStatus | null;
  dob: string | null;
  address: string | null;
  panNo: string | null;
  github_url: string | null;
}


export interface EmployeeUpdateInput extends Partial<OnboardingProfileFields> {
  name?: string;
  secondary_email?: string | null;
  discord_username?: string | null;
  designation?: string | null;
  department?: string | null;
  manager_id?: number | null;
  start_date?: string | null;
  role?: (typeof ROLES)[number];
  employee_type?: (typeof EMPLOYEE_TYPES)[number];
  internship_days?: number | null;
  internship_status?: InternshipStatus | null;
  status?: 'active' | 'terminated';
  dob?: string | null;
  address?: string | null;
  panNo?: string | null;
  github_url?: string | null;
}

export interface EmployeeResponse extends OnboardingProfileFields {
  id: number;
  name: string;
  email: string;
  secondary_email: string | null;
  discord_username: string | null;
  github_url: string | null;
  dob: string | null;
  address: string | null;
  panNo: string | null;
  profile_picture: string | null;
  id_front: string | null;
  id_back: string | null;
  designation: string | null;
  designation_id: number | null;
  department: string | null;
  department_id: number | null;
  manager_id: number | null;
  manager_name: string | null;
  start_date: string | null;
  role: (typeof ROLES)[number] | null;
  salary: string | null;
  pay_frequency: 'monthly' | 'biweekly' | 'weekly' | null;
  status: string | null;
  employee_id: string | null;
  employee_type: (typeof EMPLOYEE_TYPES)[number];
  /** Null = the default length. */
  internship_days: number | null;
  internship_status: InternshipStatus | null;
}

export function toListStatus(query: unknown): z.infer<typeof employeeListQuerySchema>['status'] {
  return bindAndValidate(employeeListQuerySchema, query, 'status must be active, inactive or all').status;
}

/** Interns are identified by role, so a type of 'intern' and a role of 'intern' must come together. */
export function assertTypeMatchesRole(employeeType: (typeof EMPLOYEE_TYPES)[number], role: string | null): void {
  if ((employeeType === 'intern') === (role === 'intern')) return;
  throw new AppError(
    employeeType === 'intern'
      ? 'employee_type intern needs role intern'
      : `An intern cannot be ${employeeType} — change role as well`,
    400,
  );
}

export function toCreateInput(body: unknown): EmployeeCreateInput {
  const b = body as Record<string, any>;
  if (!b?.name || !b?.email) {
    throw new AppError('name and email are required', 400);
  }
  const parsed = bindAndValidate(createBodySchema, body);
  const role = parsed.role || (parsed.employee_type === 'intern' ? 'intern' : 'employee');
  if (parsed.employee_type) assertTypeMatchesRole(parsed.employee_type, role);

  return {
    name: parsed.name,
    email: parsed.email,
    secondary_email: parsed.secondary_email || null,
    discord_username: parsed.discord_username || null,
    designation: parsed.designation || null,
    department: parsed.department || null,
    manager_id: parsed.manager_id || null,
    start_date: parsed.start_date || null,
    role,
    status: parsed.status === 'inactive' ? 'terminated' : parsed.status || 'active',
    employee_type: parsed.employee_type === 'part-time' ? 'part-time' : 'full-time',
    internship_days: role === 'intern' ? parsed.internship_days ?? DEFAULT_INTERNSHIP_DAYS : null,
    internship_status: role === 'intern' ? 'active' : null,
    dob: parsed.dob || null,
    address: parsed.address || null,
    panNo: parsed.panNo || null,
    github_url: parsed.github_url || null,
    gender: parsed.gender || null,
    education_level: parsed.education_level || null,
    institution_name: parsed.institution_name || null,
    field_of_study: parsed.field_of_study || null,
    graduation_date: parsed.graduation_date || null,
    previous_experience: parsed.previous_experience || null,
    areas_of_interest: parsed.areas_of_interest || null,
    linkedin_url: parsed.linkedin_url || null,
    portfolio_url: parsed.portfolio_url || null,
  };
}

export function toUpdateInput(body: unknown): EmployeeUpdateInput {
  const parsed = bindAndValidate(updateBodySchema, body);
  const b = body as Record<string, any>;
  const updates: EmployeeUpdateInput = {};
  UPDATE_FIELD_NAMES.forEach((f) => {
    if (b[f] !== undefined) (updates as any)[f] = parsed[f];
  });
  if (parsed.status === 'inactive') updates.status = 'terminated';
  return updates;
}

export type EmployeeRow = EmployeeResponse & { password_hash: string | null };

export function toResponse(employee: EmployeeRow | null): EmployeeResponse | null {
  if (!employee) return null;
  const { password_hash, ...safe } = employee;
  return safe;
}

export function toResponseList(employees: EmployeeRow[]): EmployeeResponse[] {
  return employees.map((e) => toResponse(e) as EmployeeResponse);
}

/**
 * What any signed-in colleague may see about someone else: enough for the team
 * directory, pickers and the inbox profile card. PAN, date of birth, gender,
 * addresses, phone, personal email, ID card scans and pay stay private.
 */
export const PUBLIC_EMPLOYEE_FIELDS = [
  'id',
  'name',
  'email',
  'profile_picture',
  'designation',
  'designation_id',
  'department',
  'department_id',
  'manager_id',
  'manager_name',
  'start_date',
  'role',
  'status',
  'employee_id',
  'employee_type',
  'github_url',
  'discord_username',
] as const satisfies readonly (keyof EmployeeResponse)[];

export type EmployeePublicResponse = Pick<EmployeeResponse, (typeof PUBLIC_EMPLOYEE_FIELDS)[number]>;

export interface EmployeeViewer {
  id: number | string;
  role?: string | null;
}

/** Admins and leads see everyone's full record; everyone else only their own. */
export function canSeeFullRecord(viewer: EmployeeViewer | null | undefined, employeeId: number): boolean {
  if (!viewer) return false;
  if (viewer.role === 'admin' || viewer.role === 'lead') return true;
  return Number(viewer.id) === Number(employeeId);
}

export function toPublicResponse(employee: EmployeeRow | EmployeeResponse): EmployeePublicResponse {
  const out: Record<string, unknown> = {};
  for (const field of PUBLIC_EMPLOYEE_FIELDS) out[field] = employee[field] ?? null;
  return out as EmployeePublicResponse;
}

/** The record as this viewer may see it: full for admin, lead or self, public fields otherwise. */
export function toResponseFor(
  viewer: EmployeeViewer | null | undefined,
  employee: EmployeeRow | null,
): EmployeeResponse | EmployeePublicResponse | null {
  if (!employee) return null;
  return canSeeFullRecord(viewer, employee.id) ? toResponse(employee) : toPublicResponse(employee);
}

export function toResponseListFor(
  viewer: EmployeeViewer | null | undefined,
  employees: EmployeeRow[],
): (EmployeeResponse | EmployeePublicResponse)[] {
  return employees.map((e) => toResponseFor(viewer, e) as EmployeeResponse | EmployeePublicResponse);
}
