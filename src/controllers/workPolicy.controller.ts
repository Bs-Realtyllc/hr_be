import { Request, Response } from 'express';
import * as workPolicyService from '../services/workPolicy.service';
import * as workPolicyDto from '../dtos/workPolicy.dto';
import asyncHandler from '../middleware/asyncHandler';

export const get = asyncHandler(async (_req: Request, res: Response) => {
  res.json(workPolicyDto.toResponse(await workPolicyService.get()));
});

export const save = asyncHandler(async (req: any, res: Response) => {
  const input = workPolicyDto.toSaveInput(req.body);
  await workPolicyService.save(input, req.user?.id ?? null);
  res.json({ success: true });
});
