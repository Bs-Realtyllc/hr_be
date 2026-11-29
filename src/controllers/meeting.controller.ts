import { Response } from 'express';
import * as meetingService from '../services/meeting.service';
import * as meetingDto from '../dtos/meeting.dto';
import asyncHandler from '../middleware/asyncHandler';

export const list = asyncHandler(async (req: any, res: Response) => {
  const from = req.query.from ? new Date(req.query.from as string) : undefined;
  const to   = req.query.to   ? new Date(req.query.to   as string) : undefined;
  const rows = await meetingService.list(
    from && !isNaN(from.getTime()) ? from : undefined,
    to   && !isNaN(to.getTime())   ? to   : undefined,
    req.user,
  );
  res.json(rows);
});

export const create = asyncHandler(async (req: any, res: Response) => {
  const input = meetingDto.toCreateInput(req.body);
  const result = await meetingService.create(input, req.user.id);
  res.status(201).json(result);
});



export const update = asyncHandler(async (req: any, res: Response) => {
  const input = meetingDto.toCreateInput(req.body);
  const result = await meetingService.update(req.params.id, input, req.user);
  res.json(result);
});

export const remove = asyncHandler(async (req: any, res: Response) => {
  await meetingService.remove(req.params.id, req.user);
  res.json({ success: true });
});

export const join = asyncHandler(async (req: any, res: Response) => {
  const result = await meetingService.getJoinToken(req.params.id, req.user);
  res.json(result);
});

export const end = asyncHandler(async (req: any, res: Response) => {
  const io = req.app.get('io');
  await meetingService.endMeeting(req.params.id, req.user, io);
  res.json({ success: true });
});

export const status = asyncHandler(async (req: any, res: Response) => {
  const result = await meetingService.getMeetingStatus(req.params.id, req.user.id);
  res.json(result);
});
