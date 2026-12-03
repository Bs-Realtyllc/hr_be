import { z } from 'zod';
import { bindAndValidate } from '../pkg/validation';

const ALLOWED_DOMAINS = ['bsrealtyllc.com', 'gitgi.com', 'gmail.com'];

export interface LoginInput {
  email: string;
  password: string;
}
const REQUIRED_MSG = 'Email and password required';
const loginSchema = z.object({
  email: z.string({ error: REQUIRED_MSG }).trim().min(1, REQUIRED_MSG).pipe(z.email('Invalid email address')),
  password: z.string({ error: REQUIRED_MSG }).min(1, REQUIRED_MSG),
});

const allowedDomainSchema = z
  .string()
  .refine((email) => ALLOWED_DOMAINS.includes(email.split('@')[1].toLowerCase()), {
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
  current_password: string;
  new_password: string;
}
const CURRENT_PASSWORD_MSG = 'Current password is required';
const NEW_PASSWORD_MSG = 'New password must be at least 6 characters';
const changePasswordSchema = z.object({
  current_password: z.string({ error: CURRENT_PASSWORD_MSG }).min(1, CURRENT_PASSWORD_MSG),
  new_password: z.string({ error: NEW_PASSWORD_MSG }).min(6, NEW_PASSWORD_MSG),
});

export function toChangePasswordInput(body: unknown): ChangePasswordInput {
  // No fixed message: the first failing field's message is returned, and
  // current_password is declared first so it's checked first.
  return bindAndValidate(changePasswordSchema, body);
}

export interface ForgotPasswordInput {
  email: string;
}
const forgotPasswordSchema = z.object({
  // Trim first, then validate the format — z.email() alone would reject " a@b.com ".
  email: z.string({ error: 'Email required' }).trim().min(1, 'Email required').pipe(z.email('Invalid email address')),
});

export function toForgotPasswordInput(body: unknown): ForgotPasswordInput {
  const { email } = bindAndValidate(forgotPasswordSchema, body);
  return { email };
}

export interface ResetPasswordInput {
  token: string;
  new_password: string;
}
const resetPasswordSchema = z.object({
  token: z.string().min(1),
  new_password: z.string().min(6),
});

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

const verifyOtpSchema = z.object({
  code: z.string().length(6, 'OTP must be exactly 6 digits'),
  tempToken: z.string().min(1, 'Temporary token is required'),
});

export function toVerifyOtpInput(body: unknown): VerifyOtpInput {
  return bindAndValidate(verifyOtpSchema, body, 'OTP and temporary token are required');
}

export interface TwoFactorEnableInput {
  code: string;
  secret: string;
}
const twoFactorEnableSchema = z.object({
  code: z.string().length(6, 'Verification code must be exactly 6 digits'),
  secret: z.string().min(1, 'Secret is required'),
});

export function toTwoFactorEnableInput(body: unknown): TwoFactorEnableInput {
  return bindAndValidate(twoFactorEnableSchema, body, 'Verification code and secret are required');
}

export interface TwoFactorDisableInput {
  password: string;
  code: string;
}
const twoFactorDisableSchema = z.object({
  password: z.string().min(1, 'Password is required'),
  code: z.string().length(6, 'Authenticator code must be exactly 6 digits'),
});

export function toTwoFactorDisableInput(body: unknown): TwoFactorDisableInput {
  return bindAndValidate(twoFactorDisableSchema, body, 'Password and authenticator code are required');
}

export interface TwoFactorCodeInput {
  code: string;
}
const twoFactorCodeSchema = z.object({
  code: z.string().length(6, 'Authenticator code must be exactly 6 digits'),
});

export function toTwoFactorCodeInput(body: unknown): TwoFactorCodeInput {
  return bindAndValidate(twoFactorCodeSchema, body, 'Authenticator code is required');
}

export interface TempTokenInput {
  tempToken: string;
}
const tempTokenSchema = z.object({
  tempToken: z.string().min(1, 'Temporary token is required'),
});

export function toTempTokenInput(body: unknown): TempTokenInput {
  return bindAndValidate(tempTokenSchema, body, 'Temporary token is required');
}

export interface TempTokenWithCodeInput {
  tempToken: string;
  code: string;
  rememberDevice: boolean;
}
const tempTokenWithCodeSchema = z.object({
  tempToken: z.string().min(1, 'Temporary token is required'),
  code: z.string().min(1, 'Code is required'),
  rememberDevice: z.boolean().optional(),
});

export function toTempTokenWithCodeInput(body: unknown): TempTokenWithCodeInput {
  const parsed = bindAndValidate(tempTokenWithCodeSchema, body, 'Temporary token and code are required');
  return { ...parsed, rememberDevice: parsed.rememberDevice === true };
}

