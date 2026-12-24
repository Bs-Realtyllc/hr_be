import { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import { getContext } from "../pkg/requestContext";

/** Pending-2FA tokens and signed file links share the login secret, but they are not logins. */
export function verifyLoginToken(token: string): any {
  const decoded = jwt.verify(token, process.env.JWT_SECRET as string) as any;
  if (!decoded.id) throw new jwt.JsonWebTokenError("Not a login token");
  return decoded;
}

export function authenticate(req: any, res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (!header?.startsWith("Bearer ")) {
    return res.status(401).json({ error: "No token provided" });
  }
  try {
    (req as any).user = verifyLoginToken(header.slice(7));
    const ctx = getContext();
    if (ctx) ctx.employeeId = req.user.id;
    next();
  } catch {
    res.status(401).json({ error: "Invalid or expired token" });
  }
}

export function requireRole(...roles: string[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!roles.includes((req as any).user?.role)) {
      return res.status(403).json({ error: "Insufficient permissions" });
    }
    next();
  };
}

/** Short-lived token scoped to one file, for media URLs native <audio>/<img> elements request
 *  directly and can't attach an Authorization header to. Always build the key with one of the
 *  functions below: the prefix is what stops a link for one kind of file opening another. */
export function signMediaToken(key: string): string {
  return jwt.sign({ key }, process.env.JWT_SECRET as string, { expiresIn: "15m" });
}

/** Signed-link key for one inbox voice message. */
export const audioFileKey = (key: string) => `audio:${key}`;

/** Signed-link key for one tracker screenshot. */
export const screenshotFileKey = (key: string) => `screenshot:${key}`;

/** Signed-link key for one onboarding document (see GET /onboard/:id/:type/url). */
export const onboardFileKey = (id: string | number, type: string) =>
  `onboard:${id}:${type}`;

/** Signed-link key for one employee document (see GET /profile/employee-docs). */
export const employeeDocKey = (id: string | number) => `employee-doc:${id}`;

/** Like authenticateMediaToken, for GET /profile/employee-docs/:id/file?token=... */
export function authenticateEmployeeDocToken(req: any, res: Response, next: NextFunction) {
  const token = req.query.token;
  if (typeof token !== "string") {
    return res.status(401).json({ error: "No token provided" });
  }
  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET as string) as { key: string };
    if (decoded.key !== employeeDocKey(req.params.id)) {
      return res.status(403).json({ error: "Token does not match resource" });
    }
    next();
  } catch {
    res.status(401).json({ error: "Invalid or expired token" });
  }
}

/** Like authenticateMediaToken, for GET /onboard/:id/:type?token=... */
export function authenticateOnboardFileToken(req: any, res: Response, next: NextFunction) {
  const token = req.query.token;
  if (typeof token !== "string") {
    return res.status(401).json({ error: "No token provided" });
  }
  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET as string) as { key: string };
    if (decoded.key !== onboardFileKey(req.params.id, req.params.type)) {
      return res.status(403).json({ error: "Token does not match resource" });
    }
    next();
  } catch {
    res.status(401).json({ error: "Invalid or expired token" });
  }
}

/** For GET .../:key?token=..., where toFileKey is audioFileKey or screenshotFileKey. */
export const authenticateMediaToken = (toFileKey: (key: string) => string) => (req: any, res: Response, next: NextFunction) => {
  const token = req.query.token;
  if (typeof token !== "string") {
    return res.status(401).json({ error: "No token provided" });
  }
  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET as string) as { key: string };
    if (decoded.key !== toFileKey(req.params.key)) {
      return res.status(403).json({ error: "Token does not match resource" });
    }
    next();
  } catch {
    res.status(401).json({ error: "Invalid or expired token" });
  }
};
