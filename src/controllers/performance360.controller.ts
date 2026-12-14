import { Response } from 'express';
import asyncHandler from '../middleware/asyncHandler';
import AppError from '../pkg/AppError';
import * as svc from '../services/performance360.service';
import { aggregate } from '../services/performance360Aggregator.service';

export const preview = asyncHandler(async (req: any, res: Response) => {
  if (!['admin', 'lead'].includes(req.user?.role)) throw new AppError('Forbidden', 403);
  const { employee_id, period_start, period_end } = req.query;
  if (!employee_id || !period_start || !period_end) throw new AppError('employee_id, period_start, period_end required', 400);
  const snap = await aggregate(Number(employee_id), String(period_start), String(period_end));
  res.json(snap);
});

export const generate = asyncHandler(async (req: any, res: Response) => {
  if (!['admin', 'lead'].includes(req.user?.role)) throw new AppError('Forbidden', 403);
  const { employee_id, period_start, period_end } = req.body;
  if (!employee_id || !period_start || !period_end) {
    throw new AppError('employee_id, period_start and period_end are required', 400);
  }
  const review = await svc.generate(Number(employee_id), period_start, period_end, req.user.id);
  res.status(201).json(review);
});

export const list = asyncHandler(async (req: any, res: Response) => {
  const rows = await svc.listAll(req.user);
  res.json(rows);
});

export const listForEmployee = asyncHandler(async (req: any, res: Response) => {
  const rows = await svc.listForEmployee(req.params.employeeId, req.user);
  res.json(rows);
});

export const getOne = asyncHandler(async (req: any, res: Response) => {
  const review = await svc.getById(req.params.id, req.user);
  res.json(review);
});

export const saveDraft = asyncHandler(async (req: any, res: Response) => {
  const { final_draft } = req.body;
  if (!final_draft) throw new AppError('final_draft is required', 400);
  await svc.saveDraft(req.params.id, final_draft, req.user);
  res.json({ success: true });
});

export const finalise = asyncHandler(async (req: any, res: Response) => {
  const { final_draft } = req.body;
  if (!final_draft) throw new AppError('final_draft is required', 400);
  await svc.finalise(req.params.id, final_draft, req.user);
  res.json({ success: true });
});
