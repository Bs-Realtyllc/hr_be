import { Response } from 'express';
import asyncHandler from '../middleware/asyncHandler';
import * as leaveBalanceService from '../services/leaveBalance.service';
import * as leaveBalanceDto from '../dtos/leaveBalance.dto';
import AppError from '../pkg/AppError';

export const listAdjustments = asyncHandler(async (req: any, res: Response) => {
  const employeeId = Number(req.query.employee_id);
  if (!employeeId) throw new AppError('employee_id is required', 400);
  const rows = await leaveBalanceService.listAdjustments(employeeId);
  res.json(leaveBalanceDto.toAdjustmentResponseList(rows));
});

export const addAdjustment = asyncHandler(async (req: any, res: Response) => {
  const input = leaveBalanceDto.toAdjustmentInput(req.body);
  const result = await leaveBalanceService.addAdjustment(input, req.user?.id ?? null);
  res.status(201).json(result);
});

export const importBalances = asyncHandler(async (req: any, res: Response) => {
  const input = leaveBalanceDto.toImportInput(req.body);
  const result = await leaveBalanceService.importBalances(input, req.user?.id ?? null);
  res.json(result);
});
