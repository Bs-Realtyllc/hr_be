// Reports hub data (/reports pages in the frontend). Read-only.
// Mounted at /analytics, not /reports — /api/reports is the monthly file submissions API.
import express from 'express';
import * as ctrl from '../../controllers/analytics.controller';
import { authenticate, requireRole } from '../../middleware/auth';

const router = express.Router();

// Self-serve: every role may call it; the service limits employees and interns to their own row.
router.get('/leave-balance', authenticate, requireRole('admin', 'lead', 'employee', 'intern'), ctrl.leaveBalance);
router.get('/leave-monthly', authenticate, requireRole('admin', 'lead', 'employee', 'intern'), ctrl.leaveMonthly);
router.get('/headcount', authenticate, requireRole('admin', 'lead'), ctrl.headcount);
router.get('/attendance-summary', authenticate, requireRole('admin', 'lead'), ctrl.attendanceSummary);
router.get('/department-breakdown', authenticate, requireRole('admin', 'lead'), ctrl.departmentBreakdown);
router.get('/tenure', authenticate, requireRole('admin', 'lead'), ctrl.tenure);
router.get('/hires-exits', authenticate, requireRole('admin', 'lead'), ctrl.hiresExits);
router.get('/appraisal-results', authenticate, requireRole('admin', 'lead'), ctrl.appraisalResults);
router.get('/goal-status', authenticate, requireRole('admin', 'lead'), ctrl.goalStatus);
router.get('/overtime', authenticate, requireRole('admin', 'lead'), ctrl.overtime);
router.get('/timesheet', authenticate, requireRole('admin', 'lead'), ctrl.timesheet);
router.get('/intern-duration', authenticate, requireRole('admin', 'lead'), ctrl.internDuration);
// Salary and payroll reports: admin only.
router.get('/salary-distribution', authenticate, requireRole('admin'), ctrl.salaryDistribution);
router.get('/salary-sheet', authenticate, requireRole('admin'), ctrl.salarySheet);
router.get('/tax-summary', authenticate, requireRole('admin'), ctrl.taxSummary);

export default router;
