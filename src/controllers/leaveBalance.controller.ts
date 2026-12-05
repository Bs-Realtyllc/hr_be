import { Response } from 'express';
import * as leaveBalanceService from '../services/leaveBalance.service';
import * as dto from '../dtos/leaveBalance.dto';
import asyncHandler from '../middleware/asyncHandler';

export const adjust = asyncHandler(async (req: any, res: Response) => {
  res.json(await leaveBalanceService.adjust(dto.toAdjustInput(req.body), req.user?.id ?? null));
});

export const importStarting = asyncHandler(async (req: any, res: Response) => {
  res.json(await leaveBalanceService.importStarting(dto.toImportInput(req.body), req.user?.id ?? null));
});

export const adjustments = asyncHandler(async (req: any, res: Response) => {
  const { employee_id } = dto.toAdjustmentsQuery(req.query);
  res.json(await leaveBalanceService.adjustments(employee_id));
});
