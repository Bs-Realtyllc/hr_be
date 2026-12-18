import { Response } from 'express';
import asyncHandler from '../middleware/asyncHandler';
import AppError from '../pkg/AppError';
import * as payRunService from '../services/payRun.service';
import * as dto from '../dtos/payRun.dto';

const isPayrollManager = (req: any) => ['admin', 'lead'].includes(req.user?.role);

export const listCalendar = asyncHandler(async (req: any, res: Response) => {
  const q = dto.toFiscalYearQuery(req.query);
  res.json(await payRunService.listCalendar(q.fiscal_year));
});

export const previewRun = asyncHandler(async (req: any, res: Response) => {
  const q = dto.toPeriodQuery(req.query);
  res.json(await payRunService.previewRun(q.bs_year, q.bs_month));
});

export const createRun = asyncHandler(async (req: any, res: Response) => {
  const input = dto.toCreateRunInput(req.body);
  res.status(201).json(await payRunService.createRun(input.bs_year, input.bs_month, req.user.id));
});

export const listRuns = asyncHandler(async (req: any, res: Response) => {
  const q = dto.toListRunsQuery(req.query);
  res.json(await payRunService.listRuns({ fiscalYear: q.fiscal_year, status: q.status, page: q.page, pageSize: q.page_size }));
});

export const getRun = asyncHandler(async (req: any, res: Response) => {
  res.json(await payRunService.getRun(dto.toId(req.params.id)));
});

export const changeStatus = asyncHandler(async (req: any, res: Response) => {
  const input = dto.toStatusInput(req.body);
  res.json(await payRunService.changeStatus(dto.toId(req.params.id), input.action, input.paid_on ?? null));
});

// Own slips for everyone; admins/leads may look up another employee with ?employee_id=.
export const getSlips = asyncHandler(async (req: any, res: Response) => {
  const q = dto.toSlipsQuery(req.query);
  const target = q.employee_id ?? req.user.id;
  if (target !== req.user.id && !isPayrollManager(req)) throw new AppError('Not found', 404);
  res.json(await payRunService.getSlips(target, q.fiscal_year));
});

export const getSettings = asyncHandler(async (_req: any, res: Response) => {
  res.json(await payRunService.getSettings());
});

export const updateSettings = asyncHandler(async (req: any, res: Response) => {
  res.json(await payRunService.updateSettings(dto.toSettingsInput(req.body), req.user.id));
});

export const listAdjustments = asyncHandler(async (req: any, res: Response) => {
  const q = dto.toPeriodQuery(req.query);
  res.json(await payRunService.listAdjustments(q.bs_year, q.bs_month));
});

export const createAdjustment = asyncHandler(async (req: any, res: Response) => {
  res.status(201).json(await payRunService.createAdjustment(dto.toAdjustmentInput(req.body)));
});

export const deleteAdjustment = asyncHandler(async (req: any, res: Response) => {
  await payRunService.deleteAdjustment(dto.toId(req.params.id));
  res.json({ message: 'Adjustment deleted' });
});
