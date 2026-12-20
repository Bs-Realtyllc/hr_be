import { Response } from 'express';
import asyncHandler from '../middleware/asyncHandler';
import * as analyticsLeaveBalanceRepo from '../repositories/analyticsLeaveBalance.repository';

export const leaveBalance = asyncHandler(async (req: any, res: Response) => {
  const year = req.query.year ? Number(req.query.year) : new Date().getFullYear();
  const departmentId = req.query.departmentId ? Number(req.query.departmentId) : null;
  const report = await analyticsLeaveBalanceRepo.getLeaveBalanceReport(year, departmentId);
  res.json(report);
});
