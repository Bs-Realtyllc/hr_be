import bcrypt from 'bcryptjs';
import { SHARED_SITE_URL } from '../config/tenancy';
import type { TenantConnection } from '../config/tenantDb';
import { domainNotAllowed, emailDomain } from '../dtos/auth.dto';
import type { ForgotPasswordInput, LoginInput } from '../dtos/auth.dto';
import AppError from '../pkg/AppError';
import { getContext, runAsTenant } from '../pkg/requestContext';
import * as employeeRepo from '../repositories/employee.repository';
import * as signInDomainRepo from '../repositories/signInDomain.repository';
import * as authService from './auth.service';
import { askEveryCompany } from './tenant.service';

// When all companies share one address, only the email says which company someone belongs to.
// Otherwise the company is already known, and these go straight to auth.service.ts.

type LoginDetails = Parameters<typeof authService.login>[1];

const tryAgain = () => new AppError('Could not reach your company right now. Please try again in a moment.', 503);

function useCompany(tenant: TenantConnection) {
  const ctx = getContext()!;
  ctx.tenant = tenant;
  ctx.tenantAssumed = false;
}

/** Logs in at the company that has this account, or asks which one if there are several. */
export async function login(input: LoginInput, details: LoginDetails) {
  if (!SHARED_SITE_URL) return authService.login(input, details);

  const { answers, incomplete } = await askEveryCompany(async () => ({
    allowed: await signInDomainRepo.exists(emailDomain(input.email)),
    account: await employeeRepo.findAuthByEmail(input.email),
  }));
  const allowed = answers.filter((a) => a.answer.allowed);
  const accounts = allowed.filter((a) => a.answer.account && (!input.company || a.tenant.slug === input.company));
  if (!accounts.length && incomplete) throw tryAgain();
  if (!allowed.length) throw domainNotAllowed();
  if (!accounts.length && input.company) throw new AppError('Invalid credentials', 401);

  let matches = accounts;
  if (accounts.length > 1) {
    const valid = await Promise.all(
      accounts.map(({ answer }) => bcrypt.compare(input.password, answer.account!.password_hash ?? '')),
    );
    matches = accounts.filter((_, i) => valid[i]);
    if (matches.length > 1) {
      // Only shown to someone who knows the password of every one of them.
      return { requiresCompany: true, companies: matches.map(({ tenant }) => ({ slug: tenant.slug, name: tenant.name })) };
    }
  }
  // Without a match, one company still handles it: that records the attempt and refuses it.
  useCompany((matches[0] ?? accounts[0] ?? allowed[0]).tenant);
  return authService.login(input, details);
}

/** Sends a reset link for every account with this email; each link names its company. */
export async function forgotPassword(input: ForgotPasswordInput) {
  if (!SHARED_SITE_URL) return authService.forgotPassword(input);

  const { answers, incomplete } = await askEveryCompany(() => employeeRepo.findActiveBasicByEmail(input.email));
  const accounts = answers.filter((a) => a.answer);
  if (!accounts.length && incomplete) throw tryAgain();
  if (!accounts.length) return authService.forgotPassword(input); // answers "not registered"
  await Promise.all(accounts.map(({ tenant }) => runAsTenant(tenant, () => authService.forgotPassword(input))));
}

/** Someone without an account: their company is the only one that accepts their email domain. */
export async function useCompanyOfDomain(email: string) {
  if (!SHARED_SITE_URL || !getContext()?.tenantAssumed) return;
  const { answers } = await askEveryCompany(() => signInDomainRepo.exists(emailDomain(email)));
  const accepting = answers.filter((a) => a.answer);
  if (accepting.length === 1) useCompany(accepting[0].tenant);
}
