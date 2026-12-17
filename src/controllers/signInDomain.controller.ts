import { Response } from 'express';
import * as signInDomainService from '../services/signInDomain.service';
import * as dto from '../dtos/signInDomain.dto';
import asyncHandler from '../middleware/asyncHandler';

export const list = asyncHandler(async (_req: any, res: Response) => {
  res.json(await signInDomainService.list());
});

export const add = asyncHandler(async (req: any, res: Response) => {
  res.status(201).json(await signInDomainService.add(dto.toAddInput(req.body), req.user?.id ?? null));
});

export const remove = asyncHandler(async (req: any, res: Response) => {
  res.json(await signInDomainService.remove(dto.toDomainParam(req.params.domain), req.user.id));
});
