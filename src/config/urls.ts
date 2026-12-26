import type { Request } from 'express';
import { MULTI_TENANT } from './tenancy';
import { currentTenant } from './tenantDb';

/** Address of the website, for links in emails and redirects. No trailing slash. */
export const frontendUrl = () => (MULTI_TENANT ? currentTenant().url : process.env.FRONTEND_URL);

/** Address of this API including /api, for signed file links. */
export function apiBaseUrl(req?: Request): string {
  // Each company's site also serves the API, so its links open with the right company.
  if (MULTI_TENANT) return `${currentTenant().url}/api`;
  if (process.env.API_BASE_URL) return process.env.API_BASE_URL;
  return req ? `${req.protocol}://${req.get('host')}/api` : `http://localhost:${process.env.PORT || 6002}/api`;
}

/** What a welcome email calls the place someone was added to, and where they log in. */
export const welcomeSite = () =>
  MULTI_TENANT
    ? { name: currentTenant().name, loginUrl: `${currentTenant().url}/login` }
    : { name: 'gitgi.com', loginUrl: 'https://hr.gitgi.com/login' };
