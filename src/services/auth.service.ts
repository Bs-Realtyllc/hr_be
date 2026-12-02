import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import nodemailer from 'nodemailer';
import * as employeeRepo from '../repositories/employee.repository';
import * as passwordResetTokenRepo from '../repositories/passwordResetToken.repository';
import * as otpRepo from '../repositories/otpCode.repository';
import * as loginHistoryRepo from '../repositories/loginHistory.repository';
import * as twoFactorService from './twoFactor.service';
import * as notificationPreferenceService from './notificationPreference.service';
import * as authDto from '../dtos/auth.dto';
import type { LoginInput, ChangePasswordInput, ForgotPasswordInput, ResetPasswordInput } from '../dtos/auth.dto';
import AppError from '../pkg/AppError';


function unauthorized(message: string): never {
  throw new AppError(message, 401);
}

export async function sendResetEmail(name: string, to: string, resetLink: string) {
  const transporter = nodemailer.createTransport({
    host: process.env.MAIL_HOST,
    port: Number(process.env.MAIL_PORT) || 587,
    secure: process.env.MAIL_SECURE === 'true',
    auth: {
      user: process.env.MAIL_USER,
      pass: process.env.MAIL_PASS,
    },
  });

  await transporter.sendMail({
    from: process.env.MAIL_FROM || process.env.MAIL_USER,
    to,
    subject: 'HR Platform — Password Reset',
    html: `
      <p>Hi ${name},</p>
      <p>You requested a password reset. Click the link below to set a new password.
         This link expires in <strong>1 hour</strong>.</p>
      <p><a href="${resetLink}" style="color:#4f46e5;font-weight:bold">Reset My Password</a></p>
      <p>If you didn't request this, you can safely ignore this email.</p>
      <p style="color:#888;font-size:12px">HR Platform</p>
    `,
  });
}

export async function sendNewLoginAlertEmail(name: string, to: string, ipAddress: string, userAgent: string) {
  const transporter = nodemailer.createTransport({
    host: process.env.MAIL_HOST,
    port: Number(process.env.MAIL_PORT) || 587,
    secure: process.env.MAIL_SECURE === 'true',
    auth: { user: process.env.MAIL_USER, pass: process.env.MAIL_PASS },
  });

  await transporter.sendMail({
    from: process.env.MAIL_FROM || process.env.MAIL_USER,
    to,
    subject: 'HR Platform — New Login Detected',
    html: `
      <p>Hi ${name},</p>
      <p>Your account was just signed into from a device or location we haven't seen before.</p>
      <p><strong>IP address:</strong> ${ipAddress}<br/><strong>Device/browser:</strong> ${userAgent}</p>
      <p>If this was you, no action is needed. If you don't recognize this, change your password immediately.</p>
      <p style="color:#888;font-size:12px">HR Platform Security</p>
    `,
  });
}

async function notifyNewLoginIfNeeded(employee: { id: number; name: string; email: string }, ipAddress: string, userAgent: string) {
  if (!process.env.MAIL_HOST) return;
  try {
    const enabled = await notificationPreferenceService.isEnabled(employee.id, 'new_login_detected');
    if (!enabled) return;
    await sendNewLoginAlertEmail(employee.name, employee.email, ipAddress, userAgent);
  } catch (err: any) {
    console.error(`[auth] Failed to send new-login alert for employee ${employee.id}:`, err.message);
  }
}

export async function sendPasswordChangedEmail(name: string, to: string) {
  const transporter = nodemailer.createTransport({
    host: process.env.MAIL_HOST,
    port: Number(process.env.MAIL_PORT) || 587,
    secure: process.env.MAIL_SECURE === 'true',
    auth: { user: process.env.MAIL_USER, pass: process.env.MAIL_PASS },
  });

  await transporter.sendMail({
    from: process.env.MAIL_FROM || process.env.MAIL_USER,
    to,
    subject: 'HR Platform — Your Password Was Changed',
    html: `
      <p>Hi ${name},</p>
      <p>This confirms your HR Platform account password was just changed.</p>
      <p>If you didn't make this change, contact an admin immediately.</p>
      <p style="color:#888;font-size:12px">HR Platform Security</p>
    `,
  });
}

export async function sendOtpEmail(name: string, to: string, code: string) {
  const transporter = nodemailer.createTransport({
    host: process.env.MAIL_HOST,
    port: Number(process.env.MAIL_PORT) || 587,
    secure: process.env.MAIL_SECURE === 'true',
    auth: {
      user: process.env.MAIL_USER,
      pass: process.env.MAIL_PASS,
    },
  });

  await transporter.sendMail({
    from: process.env.MAIL_FROM || process.env.MAIL_USER,
    to,
    subject: 'HR Platform — Admin Login OTP',
    html: `
      <p>Hi ${name},</p>
      <p>You are attempting to log in to the HR Platform. Your OTP code for admin verification is:</p>
      <h2 style="font-size: 24px; color: #4f46e5; letter-spacing: 4px; font-family: monospace;">${code}</h2>
      <p>This code expires in <strong>5 minutes</strong>.</p>
      <p>If you didn't request this, please change your password immediately.</p>
      <p style="color:#888;font-size:12px">HR Platform Security</p>
    `,
  });
}

export async function login(
  { email, password }: LoginInput,
  { ip, userAgent, trustedDeviceToken }: { ip?: string; userAgent?: string; trustedDeviceToken?: string | null } = {}
) {
  const ipAddress = ip || 'unknown';
  let employeeId: number | null = null;
  let success = false;
  let failureReason: string | null = null;

  try {
    const emp = await employeeRepo.findAuthByEmail(email);
    if (!emp) {
      failureReason = 'user_not_found';
      unauthorized('Invalid credentials');
    }

    employeeId = emp!.id;

    if (!emp!.password_hash) {
      failureReason = 'no_password_set';
      unauthorized('Invalid credentials');
    }

    const valid = await bcrypt.compare(password, emp!.password_hash);
    if (!valid) {
      failureReason = 'invalid_password';
      unauthorized('Invalid credentials');
    }

    success = true;

    if (emp!.two_factor_enabled) {
      const trusted = await twoFactorService.isTrustedDevice(emp!.id, trustedDeviceToken);
      if (!trusted) {
        const tempToken = jwt.sign(
          { employeeId: emp!.id, purpose: 'two_factor_pending' },
          process.env.JWT_SECRET as string,
          { expiresIn: '5m' }
        );
        return { requiresTwoFactor: true, tempToken };
      }
    }

    const userAgentValue = userAgent || 'unknown';
    const seenBefore = await loginHistoryRepo.hasPriorSuccessfulLogin(emp!.id, ipAddress, userAgentValue);
    if (!seenBefore) {
      notifyNewLoginIfNeeded({ id: emp!.id, name: emp!.name, email: emp!.email }, ipAddress, userAgentValue);
    }

    const { two_factor_enabled, ...authFields } = emp!;
    const user = authDto.toLoginResponse(authFields);
    const token = jwt.sign(user, process.env.JWT_SECRET as string, { expiresIn: '2d' });
    return { token, user };
  } finally {
    loginHistoryRepo
      .record({ employeeId, email, ipAddress, userAgent: userAgent || null, success, failureReason })
      .catch((err: any) => console.error('[auth] Failed to record login history:', err.message));
  }
}

// Decodes the short-lived token issued mid-login while a 2FA code is pending.
// Shared by the verify-code controllers (which need the employeeId before
// checking the code) and completeTwoFactorLogin (which needs it afterwards).
export function decodeTwoFactorPendingToken(tempToken: string): number {
  let decoded: any;
  try {
    decoded = jwt.verify(tempToken, process.env.JWT_SECRET as string);
  } catch {
    throw new AppError('Invalid or expired two-factor session. Please log in again.', 401);
  }

  if (decoded.purpose !== 'two_factor_pending' || !decoded.employeeId) {
    throw new AppError('Invalid token purpose', 400);
  }

  return decoded.employeeId;
}

// Called after a TOTP/backup/email-OTP code is verified — issues the full session token
export async function completeTwoFactorLogin(
  tempToken: string,
  { rememberDevice, ipAddress, userAgent }: { rememberDevice?: boolean; ipAddress?: string; userAgent?: string } = {}
) {
  const employeeId = decodeTwoFactorPendingToken(tempToken);

  const emp = await employeeRepo.findAuthById(employeeId);
  if (!emp) throw new AppError('Employee not found or inactive.', 404);

  // Reaching this point means the device wasn't trusted and the 2FA challenge
  // was just passed, so this is by definition a new-device login worth alerting on.
  notifyNewLoginIfNeeded({ id: emp.id, name: emp.name, email: emp.email }, ipAddress || 'unknown', userAgent || 'unknown');

  const user = authDto.toLoginResponse(emp);
  const token = jwt.sign(user, process.env.JWT_SECRET as string, { expiresIn: '2d' });

  let trustedDeviceToken: string | null = null;
  if (rememberDevice) {
    trustedDeviceToken = await twoFactorService.createTrustedDevice(emp.id, { ipAddress, userAgent });
  }

  return { token, user, trustedDeviceToken };
}

export async function verifyOtp({ code, tempToken, ip }: { code: string; tempToken: string; ip: string }) {
  let decoded: any;
  try {
    decoded = jwt.verify(tempToken, process.env.JWT_SECRET as string);
  } catch (err: any) {
    throw new AppError('Invalid or expired temporary session. Please try logging in again.', 401);
  }

  if (decoded.purpose !== 'admin_otp' || !decoded.employeeId) {
    throw new AppError('Invalid token purpose', 400);
  }

  const employeeId = decoded.employeeId;
  const otpRow = await otpRepo.findLatestActive(employeeId);

  if (!otpRow) {
    console.warn(`[audit] OTP verification failed (no active OTP) for employee ID ${employeeId} (IP: ${ip})`);
    throw new AppError('No active verification session found. Please try logging in again.', 400);
  }

  if (otpRow.attempts >= otpRow.max_attempts) {
    console.warn(`[audit] OTP verification blocked (max attempts exceeded) for employee ID ${employeeId} (IP: ${ip})`);
    throw new AppError('Too many failed verification attempts. Please log in again to receive a new code.', 429);
  }

  const valid = await bcrypt.compare(code, otpRow.code_hash);
  if (!valid) {
    await otpRepo.incrementAttempts(otpRow.id);
    console.warn(`[audit] OTP verification failed (incorrect code) for employee ID ${employeeId} (attempt ${otpRow.attempts + 1}/${otpRow.max_attempts}) (IP: ${ip})`);
    throw new AppError('Invalid verification code.', 400);
  }

  // OTP is valid!
  await otpRepo.markUsed(otpRow.id);
  console.log(`[audit] OTP verification succeeded for employee ID ${employeeId} (IP: ${ip})`);

  const emp = await employeeRepo.findAuthById(employeeId);
  if (!emp) {
    throw new AppError('Employee not found or inactive.', 404);
  }

  const user = authDto.toLoginResponse(emp);
  const token = jwt.sign(user, process.env.JWT_SECRET as string, { expiresIn: '2d' });
  return { token, user };
}


export async function changePassword(userId: number, { current_password, new_password }: ChangePasswordInput) {
  const currentHash = await employeeRepo.findPasswordHashById(userId);
  if (currentHash) {
    const valid = await bcrypt.compare(current_password || '', currentHash);
    if (!valid) throw new AppError('Current password is incorrect', 400);
  }

  const hash = await bcrypt.hash(new_password, 10);
  await employeeRepo.updatePasswordHash(userId, hash);

  if (process.env.MAIL_HOST) {
    notifyPasswordChangedIfNeeded(userId).catch((err: any) =>
      console.error(`[auth] Failed to send password-changed email for employee ${userId}:`, err.message),
    );
  }
}

async function notifyPasswordChangedIfNeeded(userId: number) {
  const enabled = await notificationPreferenceService.isEnabled(userId, 'password_changed');
  if (!enabled) return;
  const emp = await employeeRepo.findAuthById(userId);
  if (!emp) return;
  await sendPasswordChangedEmail(emp.name, emp.email);
}

export async function forgotPassword({ email }: ForgotPasswordInput) {
  const emp = await employeeRepo.findActiveBasicByEmail(email);

  if (!emp) throw new AppError('Email not registered ', 404);

  const token = crypto.randomBytes(32).toString('hex');
  const expiresAt = new Date(Date.now() + 60 * 60 * 1000);

  await passwordResetTokenRepo.invalidateActiveForEmployee(emp.id);
  await passwordResetTokenRepo.create(emp.id, token, expiresAt);

  const resetLink = `${process.env.FRONTEND_URL}/reset-password?token=${token}`;

  if (process.env.MAIL_HOST) {
    try {
      await sendResetEmail(emp.name, email, resetLink);
    } catch (mailErr: any) {
      console.error('[auth] Failed to send reset email:', mailErr.message);
    }
  } else {
    console.info(`[auth] MAIL_HOST not set — reset link for ${email}: ${resetLink}`);
  }
}

export async function resetPassword({ token, new_password }: ResetPasswordInput) {
  const row = await passwordResetTokenRepo.findValidByToken(token);
  if (!row) {
    throw new AppError('Invalid or expired reset link. Please request a new one.', 400);
  }

  const hash = await bcrypt.hash(new_password, 10);
  await employeeRepo.updatePasswordHash(row.employee_id, hash);
  await passwordResetTokenRepo.markUsed(row.id);
}

interface LoginHistoryQuery {
  page?: string | number;
  limit?: string | number;
}

function parsePagination(query: LoginHistoryQuery = {}) {
  // Number(query.page) is NaN for garbage input (e.g. "abc"); `|| 1` / `|| 20`
  // catches both NaN and 0 and falls back to the default instead of handing
  // LIMIT/OFFSET a NaN, which mysql2 rejects outright.
  const page = Math.max(1, Math.trunc(Number(query.page)) || 1);
  const limit = Math.min(100, Math.max(1, Math.trunc(Number(query.limit)) || 20));
  return { page, limit };
}

export async function getLoginHistory(employeeId: number, query: LoginHistoryQuery = {}) {
  const { page, limit } = parsePagination(query);
  const { entries, total } = await loginHistoryRepo.findByEmployeeId(employeeId, { page, limit });
  return { entries, total, page, limit, totalPages: Math.ceil(total / limit) };
}

export async function adminGetAllLoginHistory(query: LoginHistoryQuery = {}) {
  const { page, limit } = parsePagination(query);
  const { entries, total } = await loginHistoryRepo.findAll({ page, limit });
  return { entries, total, page, limit, totalPages: Math.ceil(total / limit) };
}

export async function adminGetEmployeeLoginHistory(employeeId: number, query: LoginHistoryQuery = {}) {
  const emp = await employeeRepo.findById(employeeId);
  if (!emp) throw new AppError('Employee not found', 404);
  return getLoginHistory(employeeId, query);
}
// Post-login /welcome page is shown once; the frontend checks this after login.
export async function getWelcomeStatus(employeeId: number) {
  const seenAt = await employeeRepo.findWelcomeSeenAt(employeeId);
  return { seen: seenAt !== null, seen_at: seenAt };
}

export async function markWelcomeSeen(employeeId: number) {
  await employeeRepo.markWelcomeSeen(employeeId);
  return getWelcomeStatus(employeeId);
}
