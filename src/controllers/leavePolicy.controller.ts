import { Request, Response } from 'express';
import * as leavePolicyService from '../services/leavePolicy.service';
import * as leavePolicyDto from '../dtos/leavePolicy.dto';
import asyncHandler from '../middleware/asyncHandler';

export const get = asyncHandler(async (_req: Request, res: Response) => {
  res.json(await leavePolicyService.get());
});

export const save = asyncHandler(async (req: any, res: Response) => {
  const input = leavePolicyDto.toSaveInput(req.body);
  await leavePolicyService.save(input, req.user?.id ?? null);
  res.json({ success: true });
});
