import '../openapi/zod-extend';
import { z } from 'zod';
import AppError from '../pkg/AppError';
import { bindAndValidate, optionalNullable } from '../pkg/validation';

const ROLES = ['admin', 'lead', 'employee', 'intern'] as const;
const GENDERS = ['male', 'female', 'other', 'prefer_not_to_say'] as const;

export const employeeRoleSchema = z.enum(ROLES).openapi('EmployeeRole');
export const INTERNSHIP_STATUSES = ['active', 'completed', 'converted', 'terminated'] as const;
/** Internship length when none is set (the Intern Duration report reads null as this). */
export const DEFAULT_INTERNSHIP_DAYS = 90;
export const internshipStatusSchema = z.enum(INTERNSHIP_STATUSES).openapi('InternshipStatus', {
  description: "Where an internship stands; 'converted' = became an employee.",
});
export type InternshipStatus = z.infer<typeof internshipStatusSchema>;

export const employeeStatusSchema = z
  .enum(['onboarding', 'active', 'on_leave', 'probation', 'offboarding', 'terminated'])
  .openapi('EmployeeStatus');

export const EMPLOYEE_TYPES = ['full-time', 'part-time', 'intern'] as const;
export const employeeTypeSchema = z.enum(EMPLOYEE_TYPES).openapi('EmployeeType', {
  description: "`intern` always goes with role `intern`; everyone else is `full-time` or `part-time`.",
});

export const employeeListQuerySchema = z.object({
  status: z.enum(['active', 'inactive', 'all']).default('active').openapi({
    description: '`active` = everyone except terminated employees. `inactive` = terminated employees only. `inactive` and `all` are for admin and lead.',
  }),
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
  internship_status: internshipStatusSchema.nullable(),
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

export const createBodySchema = z
  .object({
    name: employeeFields.name,
    email: employeeFields.email,
    secondary_email: optionalNullable(employeeFields.secondary_email),
    discord_username: optionalNullable(employeeFields.discord_username),
    designation: optionalNullable(employeeFields.designation),
    department: optionalNullable(employeeFields.department),
    manager_id: optionalNullable(employeeFields.manager_id),
    start_date: optionalNullable(employeeFields.start_date),
    role: optionalNullable(employeeFields.role).openapi({ description: 'Defaults to `employee`.' }),
    status: optionalNullable(employeeFields.status).openapi({
      description: 'Defaults to `active`. `inactive` is stored as `terminated`: the person cannot log in and gets no welcome email.',
    }),
    employee_type: optionalNullable(employeeTypeSchema).openapi({
      description: 'Defaults to `full-time`, or `intern` when role is `intern`. Sending `intern` without a role sets the role to `intern`.',
    }),
    dob: optionalNullable(employeeFields.dob),
    address: optionalNullable(employeeFields.address),
    panNo: optionalNullable(employeeFields.panNo),
    github_url: optionalNullable(employeeFields.github_url),
    internship_days: optionalNullable(employeeFields.internship_days).openapi({
      description: `Interns only; ignored for other roles. Empty = the default ${DEFAULT_INTERNSHIP_DAYS}. An intern's internship status starts as \`active\`.`,
    }),
    ...ONBOARDING_FIELDS,
  })
  .openapi('EmployeeCreateRequest', {
    description: "Department and designation are given by name and are created if they don't exist yet.",
  });

export const updateBodySchema = z
  .object({
    name: optionalNullable(employeeFields.name),
    secondary_email: optionalNullable(employeeFields.secondary_email),
    discord_username: optionalNullable(employeeFields.discord_username),
    designation: optionalNullable(employeeFields.designation).openapi({ description: 'Title; created if new.' }),
    department: optionalNullable(employeeFields.department).openapi({ description: 'Name; created if new.' }),
    manager_id: optionalNullable(employeeFields.manager_id).openapi({
      description: 'Rejected if it would create a reporting cycle.',
    }),
    start_date: optionalNullable(employeeFields.start_date),
    role: optionalNullable(employeeFields.role),
    employee_type: employeeTypeSchema.optional().openapi({
      description: 'To make someone an intern (or stop being one), send the matching `role` too.',
    }),
    status: z.enum(['active', 'inactive']).optional().openapi({
      description: 'Admin only, and not for yourself. `inactive` is stored and returned as `terminated`; `active` brings the person back.',
    }),
    dob: optionalNullable(employeeFields.dob),
    address: optionalNullable(employeeFields.address),
    panNo: optionalNullable(employeeFields.panNo),
    github_url: optionalNullable(employeeFields.github_url),
    internship_days: optionalNullable(employeeFields.internship_days).openapi({
      description: `Admin only. Internship length in days (1–730); null = the default ${DEFAULT_INTERNSHIP_DAYS}. Raise it to extend.`,
    }),
    internship_status: optionalNullable(employeeFields.internship_status).openapi({ description: 'Admin only.' }),
    ...ONBOARDING_FIELDS,
  })
  .openapi('EmployeeUpdateRequest', { description: 'Send only the fields to change. An empty body returns 400.' });
const UPDATE_FIELD_NAMES = Object.keys(updateBodySchema.shape) as (keyof EmployeeUpdateInput)[];

export const employeeResponseSchema = z
  .object({
    id: z.number().int().openapi({ example: 7 }),
    name: z.string().openapi({ example: 'Sita Sharma' }),
    email: z.string().email(),
    secondary_email: z.string().email().nullable(),
    discord_username: z.string().nullable(),
    dob: z.string().nullable(),
    address: z.string().nullable(),
    panNo: z.string().nullable(),
    profile_picture: z.string().nullable().openapi({ description: 'Filename of the uploaded document.' }),
    id_front: z.string().nullable().openapi({ description: 'Filename of the uploaded document.' }),
    id_back: z.string().nullable().openapi({ description: 'Filename of the uploaded document.' }),
    designation: z.string().nullable().openapi({ example: 'Software Engineer' }),
    designation_id: z.number().int().nullable(),
    department: z.string().nullable().openapi({ example: 'Engineering' }),
    department_id: z.number().int().nullable(),
    manager_id: z.number().int().nullable(),
    manager_name: z.string().nullable(),
    start_date: z.string().nullable(),
    role: employeeRoleSchema.nullable(),
    salary: z.string().nullable().openapi({ description: 'Current salary (decimal string). null if none is set.' }),
    pay_frequency: z.enum(['monthly', 'biweekly', 'weekly']).nullable(),
    status: z.string().nullable().openapi({ description: 'Inactive employees have `terminated`.', example: 'active' }),
    employee_id: z.string().nullable().openapi({ description: 'Company employee ID.', example: 'GITGI-007' }),
    employee_type: employeeTypeSchema,
    gender: z.enum(GENDERS).nullable(),
    education_level: z.string().nullable(),
    institution_name: z.string().nullable(),
    field_of_study: z.string().nullable(),
    graduation_date: z.string().nullable(),
    previous_experience: z.string().nullable(),
    areas_of_interest: z.string().nullable(),
    linkedin_url: z.string().nullable(),
    portfolio_url: z.string().nullable(),
    internship_days: z.number().int().nullable().openapi({ description: `Null = the default ${DEFAULT_INTERNSHIP_DAYS}.` }),
    internship_status: internshipStatusSchema.nullable().openapi({ description: 'Null for someone who was never an intern.' }),
  })
  .openapi('Employee');

export const employeeNameItemSchema = z
  .object({ id: z.number().int().openapi({ example: 7 }), name: z.string().openapi({ example: 'Sita Sharma' }) })
  .openapi('EmployeeNameItem');

export const employeeBulkRowSchema = z
  .object({
    name: z.string(),
    email: z.string().email(),
    status: z.union([employeeStatusSchema, z.literal('inactive')]).openapi({ description: '`inactive` is stored as `terminated`.' }),
    role: employeeRoleSchema.optional().openapi({ description: 'Defaults to `employee`, or `intern` when employee_type is `intern`.' }),
    employee_type: employeeTypeSchema.nullable().optional(),
    secondary_email: z.string().email().nullable().optional(),
    start_date: z.string().nullable().optional(),
    gender: z.string().nullable().optional(),
    github_url: z.string().nullable().optional(),
  })
  .openapi('EmployeeBulkRow', {
    description: '`manager_id`, `designation_id`, and `department_id` must not be present on any row.',
  });

export const bulkCreateBodySchema = z
  .object({
    employeesToAdd: z.array(employeeBulkRowSchema).min(1),
  })
  .openapi('EmployeeBulkCreateRequest');

const bulkCreatedItemSchema = z.object({
  id: z.number().int(),
  name: z.string(),
  email: z.string().email(),
  role: employeeRoleSchema,
});

export const bulkCreateResponseSchema = z
  .object({ data: z.array(bulkCreatedItemSchema) })
  .openapi('EmployeeBulkCreateResponse');

const educationInfoEntrySchema = z
  .object({
    education_level: z.string(),
    institution_name: z.string(),
    field_of_study: z.string(),
    still_enrolled: z.boolean(),
    graduation_date: z.string().nullable().openapi({ description: 'YYYY-MM-DD' }),
    certificate: z.string().nullable().openapi({ description: 'Stored file path/url, null if none uploaded.' }),
  })
  .openapi('EmployeeEducationInfoEntry');

const previousExperienceEntrySchema = z
  .object({
    company: z.string(),
    role: z.string(),
    start_date: z.string(),
    end_date: z.string().nullable(),
    employment_type: z.enum(['part-time', 'full-time']),
    work_location: z.enum(['remote', 'onsite', 'hybrid']),
    description: z.string().nullable(),
    experience_letter: z.string().nullable(),
    still_working: z.boolean(),
  })
  .openapi('EmployeePreviousExperienceEntry');

export const employeeExportRowSchema = z
  .object({
    id: z.number().int().openapi({ example: 7 }),
    employee_id: z.string().nullable().openapi({ example: 'GITGI-007' }),
    employee_type: employeeTypeSchema,
    name: z.string().openapi({ example: 'Sita Sharma' }),
    email: z.string().email(),
    secondary_email: z.string().email().nullable(),
    phone: z.string().nullable(),
    gender: z.enum(GENDERS).nullable(),
    dob: z.string().nullable(),
    nationality: z.string().nullable(),
    role: employeeRoleSchema,
    status: employeeStatusSchema,
    designation: z.string().nullable().openapi({ example: 'Software Engineer' }),
    department: z.string().nullable().openapi({ example: 'Engineering' }),
    manager: z.string().nullable().openapi({ description: "Manager's name." }),
    start_date: z.string().nullable(),
    work_location: z.enum(['remote', 'onsite', 'hybrid']).nullable(),
    work_hours: z.string().nullable().openapi({ example: '9 AM - 5 PM' }),
    timezone: z.string().nullable().openapi({ example: 'UTC' }),
    salary: z.string().nullable().openapi({ description: 'Decimal string. null if none is set.' }),
    pay_frequency: z.enum(['monthly', 'biweekly', 'weekly']).nullable(),
    current_address: z.string().nullable(),
    permanent_address: z.string().nullable(),
    emergency_contact_name: z.string().nullable(),
    emergency_contact_relation: z.string().nullable(),
    emergency_contact_phone: z.string().nullable(),
    emergency_contact_email: z.string().nullable(),
    emergency_contact_address: z.string().nullable(),
    account_holder_name: z.string().nullable(),
    account_number: z.string().nullable(),
    account_type: z.string().nullable(),
    bank_name: z.string().nullable(),
    bank_branch_name: z.string().nullable(),
    pan_no: z.string().nullable(),
    github_url: z.string().nullable(),
    linkedin_url: z.string().nullable(),
    portfolio_url: z.string().nullable(),
    discord_username: z.string().nullable(),
    education_info: z.array(educationInfoEntrySchema).nullable(),
    previous_experience_info: z.array(previousExperienceEntrySchema).nullable(),
    leave_policy_accepted: z.boolean().nullable(),
    leave_policy_accepted_at: z.string().datetime().nullable(),
    two_factor_enabled: z.boolean(),
  })
  .openapi('EmployeeExportRow', {
    description: 'Every employees-table column except password hash and 2FA secret/backup codes.',
  });

const payrollAdjustmentItemSchema = z
  .object({
    title: z.string().openapi({ example: 'Leave Deduction — 2 day(s) beyond sick balance' }),
    type: z
      .enum(['overtime_pay', 'leave_deduction', 'leave_bonus'])
      .openapi({ description: 'Other adjustment types may exist; only these three are summed.' }),
    amount: z.number().openapi({ description: 'Negative for deductions.', example: -3000 }),
  })
  .openapi('PayrollAdjustmentItem');

export const payrollSummarySchema = z
  .object({
    id: z.number().int(),
    name: z.string(),
    designation: z.string().nullable(),
    department: z.string().nullable(),
    salary: z.string().nullable().openapi({ description: 'Current salary (decimal string). null if none is set.' }),
    pay_frequency: z.enum(['monthly', 'biweekly', 'weekly']).nullable(),
    start_date: z.string().nullable(),
    working_days_this_month: z.number().int().openapi({ description: 'Mon-Fri days in the current month.', example: 22 }),
    leave_days_this_month: z
      .number()
      .int()
      .openapi({ description: 'Approved leave on weekdays in the current month.', example: 2 }),
    present_days: z.number().int().openapi({ example: 20 }),
    daily_rate: z.number().int().openapi({ description: 'salary / working days, rounded.', example: 2273 }),
    expected_pay: z.number().int().openapi({ example: 45455 }),
    overtime_pay: z.number().int().openapi({ example: 0 }),
    leave_deduction: z.number().int().openapi({ example: 0 }),
    leave_bonus: z.number().int().openapi({ example: 0 }),
    net_pay: z
      .number()
      .int()
      .openapi({ description: 'expected_pay + overtime_pay + leave_deduction + leave_bonus.', example: 45455 }),
    adjustments: z.array(payrollAdjustmentItemSchema),
  })
  .openapi('PayrollSummary');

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
  dob: string | null;
  address: string | null;
  panNo: string | null;
  github_url: string | null;
  internship_days: number | null;
  internship_status: InternshipStatus | null;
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

export function toListStatus(query: unknown): z.infer<typeof employeeListQuerySchema>['status'] {
  return bindAndValidate(employeeListQuerySchema, query, 'status must be active, inactive or all').status;
}

export function toCreateInput(body: unknown): EmployeeCreateInput {
  const b = body as Record<string, any>;
  if (!b?.name || !b?.email) {
    throw new AppError('name and email are required', 400);
  }
  const parsed = bindAndValidate(createBodySchema, body);
  const role = parsed.role || (parsed.employee_type === 'intern' ? 'intern' : 'employee');
  if (parsed.employee_type) assertTypeMatchesRole(parsed.employee_type, role);
  const isIntern = role === 'intern';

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
    internship_days: isIntern ? parsed.internship_days ?? DEFAULT_INTERNSHIP_DAYS : null,
    internship_status: isIntern ? 'active' : null,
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
