import { Request, Response } from 'express';
import * as meetingService from '../services/meeting.service';
import AppError from '../pkg/AppError';
import asyncHandler from '../middleware/asyncHandler';

export const publicInfo = asyncHandler(async (req: Request, res: Response) => {
  const info = await meetingService.getPublicInfo(req.params.id);
  res.json(info);
});

export const guestJoin = asyncHandler(async (req: Request, res: Response) => {
  const { displayName } = req.body as { displayName?: unknown };

  if (typeof displayName !== 'string' || !displayName.trim()) {
    throw new AppError('displayName is required', 400);
  }
  if (displayName.trim().length > 100) {
    throw new AppError('Display name must be 100 characters or fewer', 400);
  }

  const result = await meetingService.guestJoin(req.params.id, displayName);
  res.json(result);
});
