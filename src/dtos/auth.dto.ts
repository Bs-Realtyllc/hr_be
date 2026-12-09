import '../openapi/zod-extend';
import { z } from 'zod';
import { bindAndValidate } from '../pkg/validation';

const ALLOWED_DOMAINS = ['bsrealtyllc.com', 'gitgi.com', 'gmail.com'];

export interface LoginInput {
  email: string;
  password: string;
}
export const loginSchema = z
  .object({
    email: z.string().trim().min(1).email().openapi({ description: 'Must be on an allowed organization domain' }),
    password: z.string().min(1),
  })
  .openapi('LoginRequest');

export const userSummarySchema = z
  .object({
    id: z.number().int(),
    name: z.string(),
    email: z.string().email(),
    role: z.enum(['admin', 'lead', 'employee', 'intern']).nullable(),
    designation: z.string().nullable(),
    department: z.string().nullable(),
  })
  .openapi('UserSummary');

export const loginResponseSchema = z
  .object({
    token: z.string().openapi({ description: 'JWT, valid for 7 days' }),
    user: userSummarySchema,
  })
  .openapi('LoginResponse');

export const requiresTwoFactorResponseSchema = z
  .object({
    requiresTwoFactor: z.literal(true),
    tempToken: z.string().openapi({ description: 'Short-lived (5 min) token identifying the pending login' }),
  })
  .openapi('RequiresTwoFactorResponse', {
    description:
      "Returned instead of LoginResponse when the account has 2FA enabled and the request isn't from a trusted device. Pass tempToken to one of the /2fa/*/verify endpoints to finish signing in.",
  });

export const messageResponseSchema = z.object({ message: z.string() }).openapi('MessageResponse');

const allowedDomainSchema = z
  .string()
  .refine((email) => ALLOWED_DOMAINS.includes((email.split('@')[1] ?? '').toLowerCase()), {
    message: 'Access restricted to organization members only. Please use your company email.',
  });

export function toLoginInput(body: unknown): LoginInput {
  // 1. Shape + email format (400)
  const { email, password } = bindAndValidate(loginSchema, body);
  // 2. Domain allow-list (403) — only runs once the email is known to be valid
  bindAndValidate(allowedDomainSchema, email, undefined, 403);
  return { email, password };
}

export interface ChangePasswordInput {
  current_password?: string;
  new_password: string;
}
export const changePasswordSchema = z
  .object({
    current_password: z.string().optional().openapi({ description: 'Required if the account already has a password set' }),
    new_password: z.string().min(6),
  })
  .openapi('ChangePasswordRequest');

export function toChangePasswordInput(body: unknown): ChangePasswordInput {
  // No fixed message: the first failing field's message is returned, and
  // current_password is declared first so it's checked first.
  return bindAndValidate(changePasswordSchema, body);
}

export interface ForgotPasswordInput {
  email: string;
}
export const forgotPasswordSchema = z
  .object({ email: z.string().trim().min(1) })
  .openapi('ForgotPasswordRequest');

export function toForgotPasswordInput(body: unknown): ForgotPasswordInput {
  const { email } = bindAndValidate(forgotPasswordSchema, body);
  return { email };
}

export interface ResetPasswordInput {
  token: string;
  new_password: string;
}
export const resetPasswordSchema = z
  .object({
    token: z.string().min(1).openapi({ description: 'Token from the reset-password email link' }),
    new_password: z.string().min(6),
  })
  .openapi('ResetPasswordRequest');

export function toResetPasswordInput(body: unknown): ResetPasswordInput {
  return bindAndValidate(resetPasswordSchema, body, 'Token and new password (min 6 characters) are required');
}

export interface UserSummary {
  id: number;
  name: string;
  email: string;
  role: 'admin' | 'lead' | 'employee' | 'intern' | null;
  designation: string | null;
  department: string | null;
}

export function toLoginResponse(employee: UserSummary & { password_hash: string | null }): UserSummary {
  const { password_hash, ...user } = employee;
  return user;
}

export interface VerifyOtpInput {
  code: string;
  tempToken: string;
}

export const verifyOtpSchema = z
  .object({
    code: z.string().length(6, 'OTP must be exactly 6 digits'),
    tempToken: z.string().min(1, 'Temporary token is required'),
  })
  .openapi('VerifyOtpRequest');

export function toVerifyOtpInput(body: unknown): VerifyOtpInput {
  return bindAndValidate(verifyOtpSchema, body, 'OTP and temporary token are required');
}

export interface TwoFactorEnableInput {
  code: string;
  secret: string;
}
export const twoFactorEnableSchema = z
  .object({
    code: z.string().length(6, 'Verification code must be exactly 6 digits').openapi({
      description: '6-digit code from the authenticator app, to confirm the secret was scanned correctly',
    }),
    secret: z.string().min(1, 'Secret is required').openapi({ description: 'The secret returned by POST /2fa/setup' }),
  })
  .openapi('TwoFactorEnableInput');

export function toTwoFactorEnableInput(body: unknown): TwoFactorEnableInput {
  return bindAndValidate(twoFactorEnableSchema, body, 'Verification code and secret are required');
}

export interface TwoFactorDisableInput {
  password: string;
  code: string;
}
export const twoFactorDisableSchema = z
  .object({
    password: z.string().min(1, 'Password is required'),
    code: z.string().length(6, 'Authenticator code must be exactly 6 digits').openapi({ description: '6-digit authenticator code' }),
  })
  .openapi('TwoFactorDisableInput');

export function toTwoFactorDisableInput(body: unknown): TwoFactorDisableInput {
  return bindAndValidate(twoFactorDisableSchema, body, 'Password and authenticator code are required');
}

export interface TwoFactorCodeInput {
  code: string;
}
export const twoFactorCodeSchema = z
  .object({ code: z.string().length(6, 'Authenticator code must be exactly 6 digits').openapi({ description: '6-digit authenticator code' }) })
  .openapi('TwoFactorCodeInput');

export function toTwoFactorCodeInput(body: unknown): TwoFactorCodeInput {
  return bindAndValidate(twoFactorCodeSchema, body, 'Authenticator code is required');
}

export interface TempTokenInput {
  tempToken: string;
}
export const tempTokenSchema = z
  .object({ tempToken: z.string().min(1, 'Temporary token is required').openapi({ description: 'tempToken returned by POST /auth/login' }) })
  .openapi('TempTokenInput');

export function toTempTokenInput(body: unknown): TempTokenInput {
  return bindAndValidate(tempTokenSchema, body, 'Temporary token is required');
}

export interface TempTokenWithCodeInput {
  tempToken: string;
  code: string;
  rememberDevice: boolean;
}
export const tempTokenWithCodeSchema = z
  .object({
    tempToken: z.string().min(1, 'Temporary token is required').openapi({ description: 'tempToken returned by POST /auth/login' }),
    code: z.string().min(1, 'Code is required'),
    rememberDevice: z.boolean().optional(),
  })
  .openapi('TempTokenWithCodeInput');

export function toTempTokenWithCodeInput(body: unknown): TempTokenWithCodeInput {
  const parsed = bindAndValidate(tempTokenWithCodeSchema, body, 'Temporary token and code are required');
  return { ...parsed, rememberDevice: parsed.rememberDevice === true };
}

export const loginHistoryEntrySchema = z
  .object({
    id: z.number().int(),
    employee_id: z.number().int().nullable(),
    employee_name: z.string().nullable().optional().openapi({ description: 'Only present on the admin, all-employees listing' }),
    email: z.string().email(),
    ip_address: z.string().nullable(),
    user_agent: z.string().nullable(),
    success: z.boolean(),
    failure_reason: z.enum(['user_not_found', 'no_password_set', 'invalid_password']).nullable(),
    created_at: z.string().datetime(),
  })
  .openapi('LoginHistoryEntry');

export const paginatedLoginHistorySchema = z
  .object({
    entries: z.array(loginHistoryEntrySchema),
    total: z.number().int(),
    page: z.number().int(),
    limit: z.number().int(),
    totalPages: z.number().int(),
  })
  .openapi('PaginatedLoginHistory');

export const loginHistoryQuerySchema = z.object({
  page: z.number().int().min(1).default(1).optional(),
  limit: z.number().int().min(1).max(100).default(20).optional(),
});

export const welcomeStatusSchema = z
  .object({ seen: z.boolean(), seen_at: z.string().datetime().nullable() })
  .openapi('WelcomeStatus');

export const twoFactorStatusSchema = z
  .object({
    enabled: z.boolean(),
    backupCodesRemaining: z.number().int(),
    should_prompt: z.boolean().openapi({
      description:
        'True when 2FA is off and "Setup later" wasn\'t clicked in the last 30 days — the frontend shows the 2FA setup screen after login only then.',
    }),
    prompt_dismissed_at: z.string().datetime().nullable(),
  })
  .openapi('TwoFactorStatus');

export const twoFactorSetupSchema = z
  .object({
    secret: z.string().openapi({ description: 'Base32 TOTP secret — pass back unchanged to POST /2fa/enable' }),
    otpauthUrl: z.string().url(),
    qrDataUrl: z.string().openapi({ description: 'data: URL of a QR code encoding otpauthUrl, ready to render in an <img> tag' }),
  })
  .openapi('TwoFactorSetup');

export const backupCodesResponseSchema = z
  .object({
    backupCodes: z
      .array(z.string().openapi({ example: 'A1B2C3-D4E5F6' }))
      .openapi({ description: 'Shown once — each code can be used in place of an authenticator code exactly one time' }),
  })
  .openapi('BackupCodesResponse');

export const trustedDeviceSchema = z
  .object({
    id: z.number().int(),
    ip_address: z.string().nullable(),
    user_agent: z.string().nullable(),
    created_at: z.string().datetime(),
    last_used_at: z.string().datetime(),
    expires_at: z.string().datetime(),
  })
  .openapi('TrustedDevice');

export const revokedCountSchema = z.object({ revokedCount: z.number().int() }).openapi('RevokedCount');

