import jwt, { type SignOptions } from 'jsonwebtoken';
import { MULTI_TENANT } from '../config/tenancy';
import { currentTenant } from '../config/tenantDb';

// Every token the app issues (logins, pending 2FA, signed file links) goes through here.
// Employee ids repeat between companies, so with MULTI_TENANT on a token carries its company
// and only works there.

export function signToken(payload: object, expiresIn: SignOptions['expiresIn']): string {
  const claims = MULTI_TENANT ? { ...payload, tenant: currentTenant().slug } : payload;
  return jwt.sign(claims, process.env.JWT_SECRET as string, { expiresIn });
}

/** The company a token says it is for. Not checked: whoever uses the token must call verifyToken. */
export function companyInToken(token: unknown): string | undefined {
  const claims = typeof token === 'string' ? jwt.decode(token) : null;
  return claims && typeof claims === 'object' ? claims.tenant : undefined;
}

/** Throws if the token is invalid, expired or from another company. */
export function verifyToken<T = any>(token: string): T {
  const decoded = jwt.verify(token, process.env.JWT_SECRET as string) as any;
  if (MULTI_TENANT && decoded.tenant !== currentTenant().slug) {
    throw new jwt.JsonWebTokenError('Token belongs to another company');
  }
  return decoded;
}
