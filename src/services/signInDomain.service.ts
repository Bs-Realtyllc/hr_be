// Which email domains may sign in (Settings → Sign-in, admin only).
import * as signInDomainRepo from '../repositories/signInDomain.repository';
import * as employeeRepo from '../repositories/employee.repository';
import AppError from '../pkg/AppError';

/** "Name@Gitgi.COM" → "gitgi.com"; "" when there's no domain. */
export function domainOf(email: string): string {
  return email.split('@')[1]?.trim().toLowerCase() ?? '';
}

/** Login check: the email must be on an allowed domain. */
export async function assertAllowed(email: string) {
  const domain = domainOf(email);
  if (!domain || !(await signInDomainRepo.exists(domain))) {
    throw new AppError('Access restricted to organization members only. Please use your company email.', 403);
  }
}

export async function list() {
  const rows = await signInDomainRepo.findAllWithCounts();
  return rows.map((r) => ({ domain: r.domain, employees: Number(r.employees) }));
}

export async function add(domain: string, actorId: number | null) {
  if (await signInDomainRepo.exists(domain)) throw new AppError(`${domain} is already allowed`, 409);
  await signInDomainRepo.add(domain, actorId);
  return list();
}

/** Removing is refused for the last domain and for the admin's own, so nobody can lock everyone out. */
export async function remove(domain: string, actorId: number) {
  if (!(await signInDomainRepo.exists(domain))) throw new AppError(`${domain} isn't on the list`, 404);
  if ((await signInDomainRepo.count()) <= 1) throw new AppError('At least one domain must stay allowed, or nobody could sign in', 400);
  const me = await employeeRepo.findById(actorId);
  if (me && domainOf(String((me as any).email ?? '')) === domain) {
    throw new AppError("You can't remove your own email's domain: you'd be signed out for good", 400);
  }
  await signInDomainRepo.remove(domain);
  return list();
}
