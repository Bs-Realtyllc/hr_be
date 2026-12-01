import { z } from 'zod';
import { createApiDoc } from '../openapi/create-api-doc';
import {
  loginSchema,
  verifyOtpSchema,
  changePasswordSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
  loginHistoryQuerySchema,
  twoFactorEnableSchema,
  twoFactorDisableSchema,
  twoFactorCodeSchema,
  tempTokenSchema,
  tempTokenWithCodeSchema,
  loginResponseSchema,
  requiresTwoFactorResponseSchema,
  messageResponseSchema,
  paginatedLoginHistorySchema,
  welcomeStatusSchema,
  twoFactorStatusSchema,
  twoFactorSetupSchema,
  backupCodesResponseSchema,
  trustedDeviceSchema,
  revokedCountSchema,
} from './auth.dto';

createApiDoc({
  method: 'post',
  path: '/api/auth/login',
  tags: ['Auth'],
  summary: 'Log in with company email and password',
  description:
    "Restricted to allowed organization email domains. Returns a JWT valid for 7 days, or a RequiresTwoFactorResponse if the account has 2FA enabled and this isn't a trusted device (trustedDevice cookie). On a successful login from an IP/device combination not seen before (or any completed 2FA login), emails a new_login_detected alert if that preference is enabled (see /api/notifications/preferences).",
  body: loginSchema,
  response: z.union([loginResponseSchema, requiresTwoFactorResponseSchema]),
  successDescription: 'Authenticated, or a pending 2FA challenge',
  auth: false,
  errors: { 400: 'Missing email or password', 401: 'Invalid credentials', 403: 'Email domain not allowed' },
});

createApiDoc({
  method: 'post',
  path: '/api/auth/verify-otp',
  tags: ['Auth'],
  summary: 'Verify an emailed admin-access OTP and log in',
  description:
    'Completes the admin-access-request flow started by POST /api/onboard/request-access. Verifies the 6-digit code against the tempToken\'s OTP record and returns a JWT valid for 2 days (shorter-lived than a normal login).',
  body: verifyOtpSchema,
  response: loginResponseSchema,
  auth: false,
  errors: {
    400: 'Invalid token purpose, no active verification session, or invalid code',
    401: 'Invalid or expired temporary session',
    404: 'Employee not found or inactive',
    429: 'Too many failed verification attempts',
  },
});

createApiDoc({
  method: 'put',
  path: '/api/auth/password',
  tags: ['Auth'],
  summary: "Change the logged-in user's password",
  description: 'On success, emails a password_changed confirmation if that preference is enabled (see /api/notifications/preferences).',
  body: changePasswordSchema,
  response: messageResponseSchema,
  successDescription: 'Updated',
  auth: true,
  errors: { 400: 'Password too short', 401: 'Current password incorrect / not authenticated' },
});

createApiDoc({
  method: 'post',
  path: '/api/auth/forgot-password',
  tags: ['Auth'],
  summary: 'Request a password reset email',
  description: 'Always responds with the same message regardless of whether the email exists, to prevent enumeration.',
  body: forgotPasswordSchema,
  response: messageResponseSchema,
  successDescription: 'Request accepted',
  auth: false,
});

createApiDoc({
  method: 'post',
  path: '/api/auth/reset-password',
  tags: ['Auth'],
  summary: 'Reset password using a token from the reset email',
  body: resetPasswordSchema,
  response: messageResponseSchema,
  successDescription: 'Password reset',
  auth: false,
  errors: { 400: 'Invalid/expired token or bad password' },
});

createApiDoc({
  method: 'get',
  path: '/api/auth/login-history',
  tags: ['Auth'],
  summary: 'Get own login history',
  description:
    'Returns a paginated list of sign-in attempts (successful and failed) for the currently authenticated employee, sorted newest first. Available to every role, including admin — this always returns only the caller\'s own sessions. For the company-wide list, see GET /api/auth/admin/login-history.',
  query: loginHistoryQuerySchema,
  response: paginatedLoginHistorySchema,
  successDescription: 'OK',
  auth: true,
});

createApiDoc({
  method: 'get',
  path: '/api/auth/admin/login-history',
  tags: ['Auth'],
  summary: 'Get login history for all employees',
  description:
    "Admin only. Returns every employee's sign-in attempts, including the admin's own, with employee_name/email attached to each row. To see just the caller's own sessions, use GET /api/auth/login-history instead.",
  query: loginHistoryQuerySchema,
  response: paginatedLoginHistorySchema,
  successDescription: 'OK',
  auth: true,
  roles: ['admin'],
});

createApiDoc({
  method: 'get',
  path: '/api/auth/admin/employees/{employeeId}/login-history',
  tags: ['Auth'],
  summary: 'Get login history for a specific employee',
  description: 'Admin only. Same shape as GET /api/auth/login-history, but scoped to the given employeeId instead of the caller.',
  params: z.object({ employeeId: z.number().int() }),
  query: loginHistoryQuerySchema,
  response: paginatedLoginHistorySchema,
  successDescription: 'OK',
  auth: true,
  roles: ['admin'],
  errors: { 404: 'Employee not found' },
});

createApiDoc({
  method: 'get',
  path: '/api/auth/welcome',
  tags: ['Auth'],
  summary: 'Has the caller already seen the post-login welcome page?',
  description: 'The frontend shows /welcome after login only while `seen` is false.',
  response: welcomeStatusSchema,
  successDescription: 'OK',
  auth: true,
});

createApiDoc({
  method: 'post',
  path: '/api/auth/welcome/seen',
  tags: ['Auth'],
  summary: 'Mark the post-login welcome page as seen',
  description: 'Idempotent — the first-seen time is kept on repeat calls.',
  response: welcomeStatusSchema,
  successDescription: 'OK',
  auth: true,
});

createApiDoc({
  method: 'get',
  path: '/api/auth/2fa/status',
  tags: ['Auth'],
  summary: 'Get own 2FA status',
  response: twoFactorStatusSchema,
  successDescription: 'OK',
  auth: true,
});

createApiDoc({
  method: 'post',
  path: '/api/auth/2fa/prompt/dismiss',
  tags: ['Auth'],
  summary: '"Setup later" — hide the post-login 2FA setup prompt for 30 days',
  response: twoFactorStatusSchema,
  successDescription: 'OK — the updated status',
  auth: true,
});

createApiDoc({
  method: 'post',
  path: '/api/auth/2fa/setup',
  tags: ['Auth'],
  summary: 'Start enabling 2FA — generates a TOTP secret and QR code',
  description: 'Scan the QR code (or enter the secret manually) in an authenticator app, then confirm with POST /2fa/enable. Fails if 2FA is already enabled.',
  response: twoFactorSetupSchema,
  successDescription: 'OK',
  auth: true,
  errors: { 400: '2FA is already enabled' },
});

createApiDoc({
  method: 'post',
  path: '/api/auth/2fa/enable',
  tags: ['Auth'],
  summary: 'Confirm setup and turn 2FA on',
  description: 'Verifies the code against the secret from POST /2fa/setup, then enables 2FA and generates one-time backup codes.',
  body: twoFactorEnableSchema,
  response: backupCodesResponseSchema,
  successDescription: '2FA enabled',
  auth: true,
  errors: { 400: '2FA already enabled, or invalid verification code' },
});

createApiDoc({
  method: 'delete',
  path: '/api/auth/2fa/disable',
  tags: ['Auth'],
  summary: 'Turn 2FA off',
  description: 'Requires both the account password and a current authenticator code. Also revokes all trusted devices.',
  body: twoFactorDisableSchema,
  response: messageResponseSchema,
  successDescription: '2FA disabled',
  auth: true,
  errors: { 400: '2FA not enabled, or invalid authenticator code', 401: 'Invalid password' },
});

createApiDoc({
  method: 'post',
  path: '/api/auth/2fa/backup-codes/regenerate',
  tags: ['Auth'],
  summary: 'Invalidate existing backup codes and generate a fresh set',
  body: twoFactorCodeSchema,
  response: backupCodesResponseSchema,
  successDescription: 'OK',
  auth: true,
  errors: { 400: '2FA not enabled, or invalid authenticator code' },
});

createApiDoc({
  method: 'get',
  path: '/api/auth/2fa/trusted-devices',
  tags: ['Auth'],
  summary: 'List own trusted (2FA-skip) devices',
  response: z.array(trustedDeviceSchema),
  successDescription: 'OK',
  auth: true,
});

createApiDoc({
  method: 'delete',
  path: '/api/auth/2fa/trusted-devices',
  tags: ['Auth'],
  summary: 'Revoke all trusted devices',
  description: 'Future logins from any device will require a 2FA code again.',
  response: revokedCountSchema,
  successDescription: 'OK',
  auth: true,
});

createApiDoc({
  method: 'delete',
  path: '/api/auth/2fa/trusted-devices/{deviceId}',
  tags: ['Auth'],
  summary: 'Revoke a single trusted device',
  params: z.object({ deviceId: z.number().int() }),
  response: messageResponseSchema,
  successDescription: 'Trusted device removed',
  auth: true,
  errors: { 404: 'Trusted device not found' },
});

createApiDoc({
  method: 'post',
  path: '/api/auth/2fa/verify',
  tags: ['Auth'],
  summary: 'Complete login with a TOTP authenticator code',
  body: tempTokenWithCodeSchema,
  response: loginResponseSchema,
  successDescription: 'Authenticated',
  auth: false,
  errors: { 400: 'Invalid authenticator code', 401: 'Invalid or expired temp token' },
});

createApiDoc({
  method: 'post',
  path: '/api/auth/2fa/backup/verify',
  tags: ['Auth'],
  summary: 'Complete login with a one-time backup code',
  description: 'Each backup code can only be used once.',
  body: tempTokenWithCodeSchema,
  response: loginResponseSchema,
  successDescription: 'Authenticated',
  auth: false,
  errors: { 400: 'Invalid backup code', 401: 'Invalid or expired temp token' },
});

createApiDoc({
  method: 'post',
  path: '/api/auth/2fa/email-otp/request',
  tags: ['Auth'],
  summary: 'Email a one-time verification code as a 2FA fallback',
  description: 'Code expires in 10 minutes. Requires the tempToken from the initial login attempt.',
  body: tempTokenSchema,
  response: messageResponseSchema,
  successDescription: 'Code sent',
  auth: false,
  errors: { 401: 'Invalid or expired temp token' },
});

createApiDoc({
  method: 'post',
  path: '/api/auth/2fa/email-otp/verify',
  tags: ['Auth'],
  summary: 'Complete login with the emailed one-time code',
  body: tempTokenWithCodeSchema,
  response: loginResponseSchema,
  successDescription: 'Authenticated',
  auth: false,
  errors: { 400: 'Invalid or expired verification code', 401: 'Invalid or expired temp token' },
});
