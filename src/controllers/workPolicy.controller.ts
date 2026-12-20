import { Response } from 'express';
import asyncHandler from '../middleware/asyncHandler';
import * as workPolicyService from '../services/workPolicy.service';
import * as workPolicyDto from '../dtos/workPolicy.dto';

export const get = asyncHandler(async (_req: any, res: Response) => {
  const row = await workPolicyService.get();
  res.json(workPolicyDto.toResponse(row as any));
});

export const update = asyncHandler(async (req: any, res: Response) => {
  const input = workPolicyDto.toInput(req.body);
  const updated = await workPolicyService.update(input, req.user?.id ?? null);
  res.json(workPolicyDto.toResponse(updated as any));
});
