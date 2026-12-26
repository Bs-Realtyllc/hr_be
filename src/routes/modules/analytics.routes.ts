import express from 'express';
const router = express.Router();
import * as ctrl from '../../controllers/analytics.controller';
import { authenticate, requireRole } from '../../middleware/auth';

// Every role may call these; the service limits leads to their team and others to themselves.
router.get('/leave-balance', authenticate, ctrl.leaveBalance);
router.get('/leave-monthly', authenticate, ctrl.leaveMonthly);

// Admins see everyone, leads themselves and their direct reports.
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

// Salary and tax: admins only.
router.get('/salary-distribution', authenticate, requireRole('admin'), ctrl.salaryDistribution);
router.get('/salary-sheet', authenticate, requireRole('admin'), ctrl.salarySheet);
router.get('/tax-summary', authenticate, requireRole('admin'), ctrl.taxSummary);

export default router;
