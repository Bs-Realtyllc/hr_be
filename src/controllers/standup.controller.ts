import { Response } from 'express';
import * as standupService from '../services/standup.service';
import * as standupDto from '../dtos/standup.dto';
import asyncHandler from '../middleware/asyncHandler';
import { parsePaginationParamsOptional } from '../lib/pagination';

export const list = asyncHandler(async (req: any, res: Response) => {
  const { date, start_date, end_date, employee_id } = req.query;
  const pagination = parsePaginationParamsOptional(req.query);
  const result = await standupService.list(req.user, employee_id, date, start_date, end_date, pagination);
  if (Array.isArray(result)) {
    res.json(standupDto.toResponseList(result));
  } else {
    res.json({ data: standupDto.toResponseList(result.data), meta: result.meta });
  }
});

export const today = asyncHandler(async (req: any, res: Response) => {
  const rows = await standupService.today(req.user);
  res.json(standupDto.toResponseList(rows));
});

export const create = asyncHandler(async (req: any, res: Response) => {
  const input = standupDto.toCreateInput(req.body);
  const id = await standupService.create(input, req.user?.id ?? null);
  res.status(201).json({ id });
});
