import type { CorsOptions, CorsOptionsDelegate, CorsRequest } from 'cors';
import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { MULTI_TENANT } from '../config/tenancy';
import { isOriginalCompany } from '../config/tenantDb';
import AppError from '../pkg/AppError';
import { getContext } from '../pkg/requestContext';
import * as tenantService from '../services/tenant.service';

// nginx sets this from the subdomain and overwrites anything the client sent.
export const TENANT_HEADER = 'x-tenant-slug';

// Not about any one company.
const SHARED_PATHS = /^\/(health|swagger)(\/|$)/;

// Google sends every company back to the one address registered with it, so the company comes
// from the state we gave Google. google.controller.ts checks that the state is genuine.
const GOOGLE_CALLBACK = '/google/callback';
const companyInState = (state: unknown): string | undefined => (jwt.decode(String(state)) as any)?.tenant;

/** Works out which company a request is for. Must run after trace, which creates the context. */
export async function resolveTenant(req: Request, _res: Response, next: NextFunction) {
  if (!MULTI_TENANT || SHARED_PATHS.test(req.path)) return next();
  try {
    const slug = req.path === GOOGLE_CALLBACK ? companyInState(req.query.state) : req.get(TENANT_HEADER);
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

/** CORS settings. With MULTI_TENANT on, only the requested company's own site is allowed. */
export function corsOptions(base: CorsOptions): CorsOptions | CorsOptionsDelegate {
  if (!MULTI_TENANT) return base;
  return (req: CorsRequest, callback) => {
    tenantService.resolve(String(req.headers[TENANT_HEADER] ?? '')).then(
      (tenant) => callback(null, { ...base, origin: tenant.url }),
      () => callback(null, { ...base, origin: false }), // resolveTenant answers with the reason
    );
  };
}
