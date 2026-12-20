import { Response } from 'express';
import asyncHandler from '../middleware/asyncHandler';
import * as leaveTypeService from '../services/leaveType.service';
import * as leaveTypeDto from '../dtos/leaveType.dto';

export const list = asyncHandler(async (req: any, res: Response) => {
  const all = req.query.all === 'true';
  const rows = await leaveTypeService.list(all);
  res.json(leaveTypeDto.toResponseList(rows));
});

export const create = asyncHandler(async (req: any, res: Response) => {
  const input = leaveTypeDto.toInput(req.body);
  const key = await leaveTypeService.create(input);
  res.status(201).json({ key });
});

export const update = asyncHandler(async (req: any, res: Response) => {
  const input = leaveTypeDto.toInput(req.body);
  await leaveTypeService.update(decodeURIComponent(req.params.key), input);
  res.json({ success: true });
});
