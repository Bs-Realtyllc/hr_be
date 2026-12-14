import AppError from '../pkg/AppError';
import * as repo from '../repositories/performance360.repository';
import { aggregate } from './performance360Aggregator.service';
import { generateDraft } from './performance360AI.service';

const MIN_DAYS = Number(process.env.PERF_360_MIN_DATA_DAYS ?? 30);

function daysBetween(start: string, end: string): number {
  return Math.floor((new Date(end).getTime() - new Date(start).getTime()) / 86_400_000);
}

export async function generate(
  employeeId: number,
  periodStart: string,
  periodEnd: string,
  initiatedBy: number,
) {
  if (daysBetween(periodStart, periodEnd) < MIN_DAYS) {
    throw new AppError(
      `Review period must be at least ${MIN_DAYS} days. Adjust PERF_360_MIN_DATA_DAYS to override.`,
      400,
    );
  }

  // 1. Create a pending record so the client can poll status
  const id = await repo.create({ employeeId, initiatedBy, periodStart, periodEnd, snapshot: {} });

  // 2. Aggregate data from all modules
  const snap = await aggregate(employeeId, periodStart, periodEnd);

  // 3. Call the AI — may take 10–30 seconds
  const result = await generateDraft(snap);

  // 4. Persist the AI output
  await repo.markGenerated(id, result.aiDraft, result.biasFlags, result.modelUsed, result.tokensUsed);

  return repo.findById(id);
}

export async function getById(id: string | number, user: { id: number; role: string }) {
  const review = await repo.findById(id);
  if (!review) throw new AppError('Review not found', 404);
  const privileged = ['admin', 'lead'].includes(user.role);
  if (!privileged && review.employee_id !== user.id) throw new AppError('Forbidden', 403);
  return review;
}

export async function listForEmployee(employeeId: string | number, user: { id: number; role: string }) {
  const privileged = ['admin', 'lead'].includes(user.role);
  if (!privileged && Number(employeeId) !== user.id) throw new AppError('Forbidden', 403);
  return repo.findByEmployee(employeeId);
}

export async function listAll(user: { id: number; role: string }) {
  if (!['admin', 'lead'].includes(user.role)) throw new AppError('Forbidden', 403);
  return repo.listAll();
}

export async function saveDraft(id: string | number, finalDraft: string, user: { id: number; role: string }) {
  if (!['admin', 'lead'].includes(user.role)) throw new AppError('Forbidden', 403);
  const review = await repo.findById(id);
  if (!review) throw new AppError('Review not found', 404);
  if (review.status === 'finalised') throw new AppError('Finalised reviews cannot be edited', 400);
  await repo.updateDraft(Number(id), finalDraft);
}

export async function finalise(id: string | number, finalDraft: string, user: { id: number; role: string }) {
  if (!['admin', 'lead'].includes(user.role)) throw new AppError('Forbidden', 403);
  const review = await repo.findById(id);
  if (!review) throw new AppError('Review not found', 404);
  if (review.status === 'finalised') throw new AppError('Already finalised', 400);
  if (!finalDraft?.trim()) throw new AppError('Final draft cannot be empty', 400);
  await repo.finalise(Number(id), finalDraft);
}
