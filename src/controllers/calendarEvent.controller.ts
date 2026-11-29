import { Response } from 'express';
import * as svc from '../services/calendarEvent.service';
import asyncHandler from '../middleware/asyncHandler';

export const list = asyncHandler(async (req: any, res: Response) => {
  const from = req.query.from ? new Date(req.query.from as string) : undefined;
  const to   = req.query.to   ? new Date(req.query.to   as string) : undefined;
  res.json(await svc.list(
    from && !isNaN(from.getTime()) ? from : undefined,
    to   && !isNaN(to.getTime())   ? to   : undefined,
  ));
});

export const create = asyncHandler(async (req: any, res: Response) => {
  res.status(201).json(await svc.create(req.body, req.user.id));
});

export const update = asyncHandler(async (req: any, res: Response) => {
  res.json(await svc.update(Number(req.params.id), req.body, req.user));
});

export const remove = asyncHandler(async (req: any, res: Response) => {
  await svc.remove(Number(req.params.id), req.user);
  res.json({ success: true });
});

export const join = asyncHandler(async (req: any, res: Response) => {
  res.json(await svc.getJoinToken(Number(req.params.id), req.user));
});
