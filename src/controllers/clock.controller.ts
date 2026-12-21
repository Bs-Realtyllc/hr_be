import asyncHandler from "../middleware/asyncHandler";
import { Request, Response } from "express";
import * as clockServices from "../services/clock.service";
import * as dailyAttendanceService from "../services/dailyAttendance.service";
import { toDailyAttendanceQuery, toMyDailyAttendanceQuery } from "../dtos/clock.dto";

export const clockIn = asyncHandler(async (req: any, res: Response) => {
  const {lat, lng, source} = req.body;
  const result = await clockServices.clockIn(req.user.id, lat, lng, source === 'desktop' ? 'desktop' : 'web', req.app.get('io'));
  res
    .status(201)
    .json({ message: "clock in sucessfull", clockInTime: result.clockIn });
});

export const getClock = asyncHandler(async (req: any, res: Response) => {
  const date = req.query.date as string;
  const result = await clockServices.getClock(req.user.id, date);
  res.status(200).json({ result });
});

export const clockOut = asyncHandler(async (req: any, res: Response) => {
  const { lat, lng } = req.body;
  const result = await clockServices.clockOut(req.user.id, lat, lng, req.app.get('io'));
  res.status(200).json({ message: "clock out sucessfull", result });
});

export const pause = asyncHandler(async (req: any, res: Response) => {
  const source = req.body.source === 'idle_auto' ? 'idle_auto' : 'manual';
  const result = await clockServices.pause(req.user.id, req.body.reason, source, req.app.get('io'));
  res.status(200).json({ message: "Clock Paused Sucessfully" ,result });
});

export const startIdlePrompt = asyncHandler(async (req: any, res: Response) => {
  const responseSeconds = Number(req.body.responseSeconds);
  if (!Number.isFinite(responseSeconds) || responseSeconds <= 0) {
    return res.status(400).json({ message: 'responseSeconds must be a positive number' });
  }
  await clockServices.startIdlePrompt(req.user.id, responseSeconds, req.app.get('io'));
  res.status(200).json({ message: 'Idle prompt started' });
});

export const confirmIdlePrompt = asyncHandler(async (req: any, res: Response) => {
  await clockServices.confirmIdlePrompt(req.user.id, req.app.get('io'));
  res.status(200).json({ message: 'Idle prompt confirmed' });
});

export const resume = asyncHandler(async (req: any, res: Response) => {
  const result = await clockServices.resume(req.user.id, req.app.get('io'));
  res.status(200).json({ result });
});

export const getActiveNow = asyncHandler(async (req: any, res: Response) => {
  const result = await clockServices.getActiveNow();
  res.status(200).json({ result });
});

// controller
export const getAttendance = asyncHandler(async (req: Request, res: Response) => {
  const result = await clockServices.getAttendance(req.query);
  res.status(200).json(result);
});

export const getMyAttendance = asyncHandler(async (req: any, res: Response) => {
  // employeeId always comes from the token, never the query string —
  // this is the one attendance route every employee can call for themselves.
  const result = await clockServices.getAttendance({ ...req.query, employeeId: String(req.user.id) });
  res.status(200).json(result);
});

export const getDailyAttendance = asyncHandler(async (req: Request, res: Response) => {
  res.status(200).json(await dailyAttendanceService.team(toDailyAttendanceQuery(req.query)));
});

export const getMyDailyAttendance = asyncHandler(async (req: any, res: Response) => {
  res.status(200).json(await dailyAttendanceService.mine(req.user.id, toMyDailyAttendanceQuery(req.query)));
});

// Admin/lead get totals across all employees (or their own with ?scope=me); employee/intern only their own.
export const getClockStats = asyncHandler(async (req: any, res: Response) => {
  const result = await clockServices.getClockStats(req.query, req.user);
  res.status(200).json(result);
});

export const getClockChart = asyncHandler(async (req: any, res: Response) => {
  const result = await clockServices.getClockChart(req.query, req.user);
  res.status(200).json(result);
});
