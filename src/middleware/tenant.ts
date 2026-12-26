import type { CorsOptions, CorsOptionsDelegate, CorsRequest } from 'cors';
import { Request, Response, NextFunction } from 'express';
import { MULTI_TENANT, SHARED_SITE_URL } from '../config/tenancy';
import { isOriginalCompany } from '../config/tenantDb';
import AppError from '../pkg/AppError';
import { companyInToken } from '../pkg/authToken';
import { getContext } from '../pkg/requestContext';
import * as tenantService from '../services/tenant.service';

// nginx sets this from the subdomain and overwrites anything the client sent.
export const TENANT_HEADER = 'x-tenant-slug';

// Not about any one company.
const SHARED_PATHS = /^\/(health|swagger)(\/|$)/;

// Google sends every company back to the one address registered with it, so the company comes
// from the state we gave Google. google.controller.ts checks that the state is genuine.
const GOOGLE_CALLBACK = '/google/callback';

// Remembers whose photos to show: an <img> cannot send the login. Set by auth.controller.ts.
export const COMPANY_COOKIE = 'company';
const companyInCookie = (req: Request) => req.get('cookie')?.match(/(?:^|;\s*)company=([a-z0-9-]+)/)?.[1];

/**
 * The company when all of them share one address. A made-up answer gains nothing: logins and
 * file links are checked against this company afterwards (verifyToken).
 */
function companyInRequest(req: Request): string | undefined {
  return (
    companyInToken(req.get('authorization')?.replace(/^Bearer /, '')) ??
    companyInToken(req.query.token) ?? // signed file links
    companyInToken(req.body?.tempToken) ?? // login waiting for its 2FA code
    (req.path === '/auth/reset-password' ? String(req.body?.token).match(/^([a-z0-9-]+)\./)?.[1] : undefined) ??
    // Pages without a login, for example a new hire's onboarding form.
    (typeof req.query.company === 'string' ? req.query.company : undefined) ??
    (req.baseUrl === '/uploads' ? companyInCookie(req) : undefined)
  );
}

async function sharedSiteTenant(req: Request) {
  const slug = companyInRequest(req);
  // Nobody is logged in, or it is one of the outside services that only the original company has.
  if (!slug) return tenantService.resolveOriginal();
  return tenantService.resolve(slug).catch((err) => {
    // Logs them out, instead of every page failing with "Company not found".
    if (err.status === 404 && req.get('authorization')) throw new AppError('Invalid or expired token', 401);
    throw err;
  });
}

/** Works out which company a request is for. Must run after trace, which creates the context. */
export async function resolveTenant(req: Request, _res: Response, next: NextFunction) {
  if (!MULTI_TENANT || SHARED_PATHS.test(req.path)) return next();
  try {
    if (SHARED_SITE_URL && req.path !== GOOGLE_CALLBACK) {
      const ctx = getContext()!;
      ctx.tenant = await sharedSiteTenant(req);
      ctx.tenantAssumed = !companyInRequest(req);
      return next();
    }
    const slug = req.path === GOOGLE_CALLBACK ? companyInToken(req.query.state) : req.get(TENANT_HEADER);
    if (!slug) throw new AppError('Company not identified', 400);
    const tenant = await tenantService.resolve(slug);
    getContext()!.tenant = tenant;
    next();
  } catch (err) {
    next(err);
  }
}

/** For services whose settings in .env belong to the original company. */
export function originalCompanyOnly(_req: Request, _res: Response, next: NextFunction) {
  next(isOriginalCompany() ? undefined : new AppError('Not set up for this company', 404));
}

/** CORS settings. When companies have their own addresses, only the requested one's is allowed. */
export function corsOptions(base: CorsOptions): CorsOptions | CorsOptionsDelegate {
  if (!MULTI_TENANT || SHARED_SITE_URL) return base;
  return (req: CorsRequest, callback) => {
    tenantService.resolve(String(req.headers[TENANT_HEADER] ?? '')).then(
      (tenant) => callback(null, { ...base, origin: tenant.url }),
      () => callback(null, { ...base, origin: false }), // resolveTenant answers with the reason
    );
  };
}
