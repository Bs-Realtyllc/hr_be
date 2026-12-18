import { Response } from 'express';
import * as leaveTypeService from '../services/leaveType.service';
import * as leaveTypeDto from '../dtos/leaveType.dto';
import asyncHandler from '../middleware/asyncHandler';

export const list = asyncHandler(async (req: any, res: Response) => {
  // Deactivated types are only for admins managing them.
  const includeInactive = req.query.all === 'true' && req.user?.role === 'admin';
  const rows = await leaveTypeService.list(includeInactive);
  res.json(rows.map(leaveTypeDto.toResponse));
});

export const create = asyncHandler(async (req: any, res: Response) => {
  const row = await leaveTypeService.create(leaveTypeDto.toCreateInput(req.body), req.user?.id ?? null);
  res.status(201).json(leaveTypeDto.toResponse(row));
});

export const update = asyncHandler(async (req: any, res: Response) => {
  const row = await leaveTypeService.update(String(req.params.key), leaveTypeDto.toUpdateInput(req.body), req.user?.id ?? null);
  res.json(leaveTypeDto.toResponse(row));
});

