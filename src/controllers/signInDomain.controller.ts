import { Response } from 'express';
import asyncHandler from '../middleware/asyncHandler';
import * as signInDomainService from '../services/signInDomain.service';
import * as signInDomainDto from '../dtos/signInDomain.dto';

export const list = asyncHandler(async (_req: any, res: Response) => {
  const rows = await signInDomainService.list();
  res.json(signInDomainDto.toResponseList(rows));
});

export const add = asyncHandler(async (req: any, res: Response) => {
  const { domain } = signInDomainDto.toInput(req.body);
  const rows = await signInDomainService.add(domain, req.user?.id ?? null);
  res.status(201).json(signInDomainDto.toResponseList(rows));
});

export const remove = asyncHandler(async (req: any, res: Response) => {
  const domain = decodeURIComponent(req.params.domain);
  const rows = await signInDomainService.remove(domain);
  res.json(signInDomainDto.toResponseList(rows));
});
