import { Response } from 'express';
import * as performanceService from '../services/performance.service';
import * as cycleService from '../services/performanceCycle.service';
import * as performanceDto from '../dtos/performance.dto';
import asyncHandler from '../middleware/asyncHandler';
import AppError from '../pkg/AppError';

export const list = asyncHandler(async (req: any, res: Response) => {
  const { employee_id, status } = req.query;
  const rows = await performanceService.list(req.user, employee_id, status);
  res.json(rows);
});

export const trend = asyncHandler(async (req: any, res: Response) => {
  const rows = await performanceService.trend(req.params.employeeId, req.user);
  res.json(rows);
});

export const create = asyncHandler(async (req: any, res: Response) => {
  if (!['admin', 'lead'].includes(req.user?.role)) {
    throw new AppError('Insufficient permissions', 403);
  }
  const input = performanceDto.toCreateInput(req.body, req.user.id);
  const id = await performanceService.create(input, req.user);
  res.status(201).json({ id });
});

export const update = asyncHandler(async (req: any, res: Response) => {
  const input = performanceDto.toUpdateInput(req.body);
  await performanceService.update(req.params.id, input, req.user);
  res.json({ success: true });
});

export const submit = asyncHandler(async (req: any, res: Response) => {
  await performanceService.submit(req.params.id, req.user);
  res.json({ success: true });
});

export const acknowledge = asyncHandler(async (req: any, res: Response) => {
  await performanceService.acknowledge(req.params.id, req.body.employee_comments || null, req.user);
  res.json({ success: true });
});

export const remove = asyncHandler(async (req: any, res: Response) => {
  await performanceService.remove(req.params.id, req.user);
  res.json({ success: true });
});

// ─────────────────────────────────────────────
//  Growth (Module 3) handlers
// ─────────────────────────────────────────────

export const requestSelfAssess = asyncHandler(async (req: any, res: Response) => {
  await performanceService.requestSelfAssess(req.params.id, req.user);
  res.json({ success: true });
});

export const submitSelfAssess = asyncHandler(async (req: any, res: Response) => {
  const input = performanceDto.toSelfAssessInput(req.body);
  await performanceService.submitSelfAssess(req.params.id, input, req.user);
  res.json({ success: true });
});

export const updateFinalRating = asyncHandler(async (req: any, res: Response) => {
  const finalRating = parseFloat(req.body.final_rating);
  if (isNaN(finalRating) || finalRating < 0 || finalRating > 5) {
    throw new AppError('final_rating must be a number between 0 and 5', 400);
  }
  const goalRatings = req.body.goal_ratings ?? null;
  await performanceService.updateFinalRating(req.params.id, finalRating, goalRatings, req.user);
  res.json({ success: true });
});

export const calibrationList = asyncHandler(async (req: any, res: Response) => {
  const { cycle_id } = req.query;
  const rows = await performanceService.listCalibration(req.user, cycle_id);
  res.json(rows);
});

// ─── Cycle controllers ───────────────────────

export const listCycles = asyncHandler(async (req: any, res: Response) => {
  const { status } = req.query;
  const rows = await cycleService.listCycles(req.user, status);
  res.json(rows);
});

export const createCycle = asyncHandler(async (req: any, res: Response) => {
  const input = performanceDto.toCycleCreateInput(req.body);
  const id = await cycleService.createCycle(input, req.user);
  res.status(201).json({ id });
});

export const getCycle = asyncHandler(async (req: any, res: Response) => {
  const data = await cycleService.getCycle(req.params.id, req.user);
  res.json(data);
});

export const updateCycle = asyncHandler(async (req: any, res: Response) => {
  const input = performanceDto.toCycleUpdateInput(req.body);
  await cycleService.updateCycle(req.params.id, input, req.user);
  res.json({ success: true });
});
