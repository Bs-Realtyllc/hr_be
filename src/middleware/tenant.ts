import { Request, Response, NextFunction } from 'express';
import { MULTI_TENANT } from '../config/tenancy';
import AppError from '../pkg/AppError';
import { getContext } from '../pkg/requestContext';
import * as tenantService from '../services/tenant.service';

// nginx sets this from the subdomain and overwrites anything the client sent.
export const TENANT_HEADER = 'x-tenant-slug';

// Not about any one company.
const SHARED_PATHS = /^\/(health|swagger)(\/|$)/;

/** Works out which company a request is for. Must run after trace, which creates the context. */
export async function resolveTenant(req: Request, _res: Response, next: NextFunction) {
  if (!MULTI_TENANT || SHARED_PATHS.test(req.path)) return next();
  try {
    const slug = req.get(TENANT_HEADER);
    if (!slug) throw new AppError('Company not identified', 400);
    const tenant = await tenantService.resolve(slug);
    getContext()!.tenant = tenant;
    next();
  } catch (err) {
    next(err);
  }
}
