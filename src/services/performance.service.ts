import * as performanceRepo from '../repositories/performanceReview.repository';
import AppError from '../pkg/AppError';
import type {
  PerformanceCreateInput,
  PerformanceUpdateInput,
  SelfAssessInput,
} from '../dtos/performance.dto';

interface AuthUser {
  id: number;
  role: string;
}

export async function list(user: AuthUser, employeeIdFilter?: string, status?: string) {
  const privileged = ['admin', 'lead'].includes(user.role);
  // console.log(user, employeeIdFilter, status)
  const filterEmployeeId = privileged ? employeeIdFilter : user.id;
  return performanceRepo.findWithNames({ employeeId: filterEmployeeId, status });
}

export async function trend(employeeId: string, user: AuthUser) {
  const privileged = ['admin', 'lead'].includes(user.role);
  if (!privileged && Number(employeeId) !== user.id) {
    throw new AppError('Insufficient permissions', 403);
  }
  return performanceRepo.ratingTrendByEmployee(employeeId);
}

export async function create(data: PerformanceCreateInput, user: AuthUser) {
  if (!['admin', 'lead'].includes(user.role)) {
    throw new AppError('Insufficient permissions', 403);
  }
  try {
    return await performanceRepo.create(data);
  } catch (err: any) {
    if (err.code === 'ER_DUP_ENTRY') {
      throw new AppError('A review for this period already exists for this employee', 400);
    }
    throw err;
  }
}

export async function update(id: string, data: PerformanceUpdateInput, user: AuthUser) {
  if (!['admin', 'lead'].includes(user.role)) {
    throw new AppError('Insufficient permissions', 403);
  }
  const review: any = await performanceRepo.findById(id);
  if (!review) throw new AppError('Not found', 404);
  if (review.status !== 'draft') {
    throw new AppError('Only draft reviews can be edited', 400);
  }
  await performanceRepo.update(id, data, user.id);
}

export async function submit(id: string, user: AuthUser) {
  if (!['admin', 'lead'].includes(user.role)) {
    throw new AppError('Insufficient permissions', 403);
  }
  const review: any = await performanceRepo.findById(id);
  if (!review) throw new AppError('Not found', 404);
  // Allow submission from draft OR self_assessed (manager saw employee's self-assessment)
  if (!['draft', 'self_assessed'].includes(review.status)) {
    throw new AppError('Review has already been submitted or is awaiting self-assessment', 400);
  }
  await performanceRepo.submit(id, user.id);
}

export async function acknowledge(id: string, employeeComments: string | null, user: AuthUser) {
  const review: any = await performanceRepo.findById(id);
  if (!review) throw new AppError('Not found', 404);
  if (review.employee_id !== user.id) {
    throw new AppError('Only the reviewed employee can acknowledge this review', 403);
  }
  if (review.status !== 'submitted') {
    throw new AppError('Only submitted reviews can be acknowledged', 400);
  }
  await performanceRepo.acknowledge(id, employeeComments, user.id);
}

export async function remove(id: string, user: AuthUser) {
  if (!['admin', 'lead'].includes(user.role)) {
    throw new AppError('Insufficient permissions', 403);
  }
  const review: any = await performanceRepo.findById(id);
  if (!review) throw new AppError('Not found', 404);
  if (review.status !== 'draft') {
    throw new AppError('Only draft reviews can be deleted', 400);
  }
  await performanceRepo.remove(id);
}

// ─────────────────────────────────────────────
//  Growth (Module 3) additions
// ─────────────────────────────────────────────

/** Manager requests self-assessment from employee (draft → self_assess_requested) */
export async function requestSelfAssess(id: string, user: AuthUser) {
  if (!['admin', 'lead'].includes(user.role)) {
    throw new AppError('Insufficient permissions', 403);
  }
  const review: any = await performanceRepo.findById(id);
  if (!review) throw new AppError('Not found', 404);
  if (review.status !== 'draft') {
    throw new AppError('Self-assessment can only be requested on draft reviews', 400);
  }
  await performanceRepo.requestSelfAssess(id, user.id);
}

/** Employee submits their self-assessment (self_assess_requested → self_assessed) */
export async function submitSelfAssess(id: string, data: SelfAssessInput, user: AuthUser) {
  const review: any = await performanceRepo.findById(id);
  if (!review) throw new AppError('Not found', 404);
  // Employee must own the review
  if (review.employee_id !== user.id && !['admin', 'lead'].includes(user.role)) {
    throw new AppError('Insufficient permissions', 403);
  }
  if (review.status !== 'self_assess_requested') {
    throw new AppError('Self-assessment can only be submitted when requested', 400);
  }
  await performanceRepo.submitSelfAssess(
    id,
    {
      self_ratings: data.self_ratings,
      self_strengths: data.self_strengths ?? null,
      self_improvements: data.self_improvements ?? null,
    },
    user.id
  );
}

/** Admin / manager sets final_rating (and optionally goal_ratings) */
export async function updateFinalRating(
  id: string,
  finalRating: number,
  goalRatings: Record<string, string> | null,
  user: AuthUser
) {
  if (!['admin', 'lead'].includes(user.role)) {
    throw new AppError('Insufficient permissions', 403);
  }
  const review: any = await performanceRepo.findById(id);
  if (!review) throw new AppError('Not found', 404);
  await performanceRepo.updateFinalRating(id, finalRating, goalRatings, user.id);
}

/** Calibration list — all reviews with employee/dept info, optionally filtered by cycle */
export async function listCalibration(user: AuthUser, cycleId?: string) {
  if (!['admin', 'lead'].includes(user.role)) {
    throw new AppError('Insufficient permissions', 403);
  }
  return performanceRepo.findForCalibration(cycleId ? Number(cycleId) : undefined);
}
