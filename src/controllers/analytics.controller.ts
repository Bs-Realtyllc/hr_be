import { Response } from 'express';
import * as analyticsService from '../services/analytics.service';
import {
  attendanceSummaryQuerySchema, headcountQuerySchema, leaveBalanceQuerySchema, leaveMonthlyQuerySchema, salarySheetQuerySchema,
  departmentBreakdownQuerySchema, hiresExitsQuerySchema, salaryDistributionQuerySchema, tenureQuerySchema,
  appraisalResultsQuerySchema, goalStatusQuerySchema, overtimeQuerySchema, taxSummaryQuerySchema, timesheetQuerySchema, internDurationQuerySchema,
} from '../dtos/analytics.dto';
import { bindAndValidate } from '../pkg/validation';
import asyncHandler from '../middleware/asyncHandler';

// GET /api/analytics/leave-monthly?year=&leaveType=&departmentId=
export const leaveMonthly = asyncHandler(async (req: any, res: Response) => {
  const query = bindAndValidate(leaveMonthlyQuerySchema, req.query);
  res.json(await analyticsService.leaveMonthly(req.user, query));
});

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

// GET /api/analytics/department-breakdown?months=
export const departmentBreakdown = asyncHandler(async (req: any, res: Response) => {
  const query = bindAndValidate(departmentBreakdownQuerySchema, req.query);
  res.json(await analyticsService.departmentBreakdown(req.user, query));
});

// GET /api/analytics/tenure?departmentId=
export const tenure = asyncHandler(async (req: any, res: Response) => {
  const query = bindAndValidate(tenureQuerySchema, req.query);
  res.json(await analyticsService.tenure(req.user, query));
});

// GET /api/analytics/hires-exits?months=&departmentId=
export const hiresExits = asyncHandler(async (req: any, res: Response) => {
  const query = bindAndValidate(hiresExitsQuerySchema, req.query);
  res.json(await analyticsService.hiresExits(req.user, query));
});

// GET /api/analytics/salary-distribution?departmentId=
export const salaryDistribution = asyncHandler(async (req: any, res: Response) => {
  const query = bindAndValidate(salaryDistributionQuerySchema, req.query);
  res.json(await analyticsService.salaryDistribution(query));
});

// GET /api/analytics/appraisal-results?period=&includeDrafts=&departmentId=
export const appraisalResults = asyncHandler(async (req: any, res: Response) => {
  const query = bindAndValidate(appraisalResultsQuerySchema, req.query);
  res.json(await analyticsService.appraisalResults(req.user, query));
});

// GET /api/analytics/goal-status?category=&departmentId=
export const goalStatus = asyncHandler(async (req: any, res: Response) => {
  const query = bindAndValidate(goalStatusQuerySchema, req.query);
  res.json(await analyticsService.goalStatus(req.user, query));
});

// GET /api/analytics/overtime?year=&month=&departmentId=
export const overtime = asyncHandler(async (req: any, res: Response) => {
  const query = bindAndValidate(overtimeQuerySchema, req.query);
  res.json(await analyticsService.overtime(req.user, query));
});

// GET /api/analytics/intern-duration?departmentId=
export const internDuration = asyncHandler(async (req: any, res: Response) => {
  const query = bindAndValidate(internDurationQuerySchema, req.query);
  res.json(await analyticsService.internDuration(req.user, query));
});

// GET /api/analytics/timesheet?from=&to=&departmentId=
export const timesheet = asyncHandler(async (req: any, res: Response) => {
  const query = bindAndValidate(timesheetQuerySchema, req.query);
  res.json(await analyticsService.timesheet(req.user, query));
});

// GET /api/analytics/tax-summary?year=&month=&departmentId=
export const taxSummary = asyncHandler(async (req: any, res: Response) => {
  const query = bindAndValidate(taxSummaryQuerySchema, req.query);
  res.json(await analyticsService.taxSummary(query));
});
