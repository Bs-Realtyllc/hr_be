import * as reportRequestRepo from '../repositories/reportRequest.repository';
import AppError from '../pkg/AppError';
import type { CreateReportRequestInput, REPORT_REQUEST_STATUSES } from '../dtos/reportRequest.dto';

interface AuthUser {
  id: number;
  role: string;
}

/** Admins review every request; anyone else sees only their own. */
export async function list(user: AuthUser) {
  return reportRequestRepo.list(user.role === 'admin' ? undefined : user.id);
}

export async function create(user: AuthUser, input: CreateReportRequestInput) {
  const id = await reportRequestRepo.create(user.id, input.title, input.description);
  return reportRequestRepo.findById(id);
}

export async function updateStatus(user: AuthUser, id: number, status: (typeof REPORT_REQUEST_STATUSES)[number]) {
  const found = await reportRequestRepo.updateStatus(id, status, user.id);
  if (!found) throw new AppError('Report request not found', 404);
  return reportRequestRepo.findById(id);
}
