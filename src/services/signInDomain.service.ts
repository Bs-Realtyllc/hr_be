import * as signInDomainRepo from '../repositories/signInDomain.repository';
import AppError from '../pkg/AppError';

export async function list() {
  return signInDomainRepo.findAll();
}

export async function add(domain: string, actorId: number | null) {
  if (await signInDomainRepo.exists(domain)) {
    throw new AppError(`Domain "${domain}" is already in the list`, 409);
  }
  await signInDomainRepo.add(domain, actorId);
  return signInDomainRepo.findAll();
}

export async function remove(domain: string) {
  if (!(await signInDomainRepo.exists(domain))) {
    throw new AppError('Domain not found', 404);
  }
  await signInDomainRepo.remove(domain);
  return signInDomainRepo.findAll();
}
