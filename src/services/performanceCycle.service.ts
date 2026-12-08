import * as cycleRepo from '../repositories/performanceCycle.repository';
import * as reviewRepo from '../repositories/performanceReview.repository';
import AppError from '../pkg/AppError';
import type { CycleCreateInput, CycleUpdateInput } from '../dtos/performance.dto';

interface AuthUser {
  id: number;
  role: string;
}

function requirePrivileged(user: AuthUser) {
  if (!['admin', 'lead'].includes(user.role)) {
    throw new AppError('Insufficient permissions', 403);
  }
}

export async function listCycles(user: AuthUser, status?: string) {
  requirePrivileged(user);
  const cycles = await cycleRepo.findAll(status);
  // Attach summary counts for each cycle
  const withSummary = await Promise.all(
    cycles.map(async c => {
      const summary = await cycleRepo.cycleSummary(c.id);
      return { ...c, summary };
    })
  );
  return withSummary;
}

export async function getCycle(id: string, user: AuthUser) {
  requirePrivileged(user);
  const cycle = await cycleRepo.findById(id);
  if (!cycle) throw new AppError('Cycle not found', 404);
  const [summary, reviews] = await Promise.all([
    cycleRepo.cycleSummary(cycle.id),
    cycleRepo.findCycleReviews(cycle.id),
  ]);
  return { ...cycle, summary, reviews };
}

export async function createCycle(data: CycleCreateInput, user: AuthUser) {
  requirePrivileged(user);
  const cycleId = await cycleRepo.create({
    name: data.name,
    period_label: data.period_label,
    due_date: data.due_date,
    created_by: user.id,
  });

  // Auto-create draft reviews for included employees (if any)
  if (data.employee_ids && data.employee_ids.length > 0) {
    const reviewIds: number[] = [];
    for (const empId of data.employee_ids) {
      try {
        const reviewId = await reviewRepo.create({
          employee_id: empId,
          reviewer_id: user.id,
          review_period: data.period_label,
          overall_rating: null,
          category_ratings: {},
          strengths: null,
          improvements: null,
          manager_comments: null,
        });
        reviewIds.push(reviewId);
      } catch (err: any) {
        // If duplicate review period for employee, skip silently
        if (err.code !== 'ER_DUP_ENTRY') throw err;
      }
    }
    if (reviewIds.length > 0) {
      await cycleRepo.addReviews(cycleId, reviewIds);
    }
  }

  return cycleId;
}

export async function updateCycle(id: string, data: CycleUpdateInput, user: AuthUser) {
  requirePrivileged(user);
  const cycle = await cycleRepo.findById(id);
  if (!cycle) throw new AppError('Cycle not found', 404);
  if (cycle.status === 'cancelled') {
    throw new AppError('Cannot update a cancelled cycle', 400);
  }
  await cycleRepo.update(id, {
    name: data.name,
    period_label: data.period_label,
    due_date: data.due_date,
    status: data.status,
  });
}
