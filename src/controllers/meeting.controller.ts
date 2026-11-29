import { Response } from 'express';
import * as meetingService from '../services/meeting.service';
import * as meetingDto from '../dtos/meeting.dto';
import asyncHandler from '../middleware/asyncHandler';

export const list = asyncHandler(async (req: any, res: Response) => {
  const rows = await meetingService.list(meetingDto.toRange(req.query));
  res.json(meetingDto.toResponseList(rows));
});

export const create = asyncHandler(async (req: any, res: Response) => {
  const input = meetingDto.toCreateInput(req.body);
  const row = await meetingService.create(input, req.user.id);
  res.status(201).json(meetingDto.toResponse(row));
});

export const update = asyncHandler(async (req: any, res: Response) => {
  const input = meetingDto.toUpdateInput(req.body);
  const row = await meetingService.update(req.params.id, input, req.user);
  res.json(meetingDto.toResponse(row));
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
