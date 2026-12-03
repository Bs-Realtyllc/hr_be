import { Response } from 'express';
import * as analyticsService from '../services/analytics.service';
import {
  attendanceSummaryQuerySchema, headcountQuerySchema, leaveBalanceQuerySchema, salarySheetQuerySchema,
} from '../dtos/analytics.dto';
import { bindAndValidate } from '../pkg/validation';
import asyncHandler from '../middleware/asyncHandler';

// GET /api/analytics/leave-balance?year=&departmentId=
export const leaveBalance = asyncHandler(async (req: any, res: Response) => {
  const query = bindAndValidate(leaveBalanceQuerySchema, req.query);
  res.json(await analyticsService.leaveBalance(req.user, query));
});

// GET /api/analytics/headcount?months=&departmentId=
export const headcount = asyncHandler(async (req: any, res: Response) => {
  const query = bindAndValidate(headcountQuerySchema, req.query);
  res.json(await analyticsService.headcount(req.user, query));
});

// GET /api/analytics/attendance-summary?year=&month=&departmentId=
export const attendanceSummary = asyncHandler(async (req: any, res: Response) => {
  const query = bindAndValidate(attendanceSummaryQuerySchema, req.query);
  res.json(await analyticsService.attendanceSummary(req.user, query));
});

// GET /api/analytics/salary-sheet?year=&month=&departmentId=&employmentType=
export const salarySheet = asyncHandler(async (req: any, res: Response) => {
  const query = bindAndValidate(salarySheetQuerySchema, req.query);
  res.json(await analyticsService.salarySheet(query));
});
