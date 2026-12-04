// Reports hub data (/reports pages in the frontend). Read-only.
// Mounted at /analytics, not /reports — /api/reports is the monthly file submissions API.
import express from 'express';
import * as ctrl from '../../controllers/analytics.controller';
import { authenticate, requireRole } from '../../middleware/auth';

const router = express.Router();

router.get('/leave-balance', authenticate, requireRole('admin', 'lead'), ctrl.leaveBalance);
router.get('/headcount', authenticate, requireRole('admin', 'lead'), ctrl.headcount);
router.get('/attendance-summary', authenticate, requireRole('admin', 'lead'), ctrl.attendanceSummary);
router.get('/department-breakdown', authenticate, requireRole('admin', 'lead'), ctrl.departmentBreakdown);
router.get('/tenure', authenticate, requireRole('admin', 'lead'), ctrl.tenure);
router.get('/hires-exits', authenticate, requireRole('admin', 'lead'), ctrl.hiresExits);
router.get('/appraisal-results', authenticate, requireRole('admin', 'lead'), ctrl.appraisalResults);
router.get('/goal-status', authenticate, requireRole('admin', 'lead'), ctrl.goalStatus);
// Salary and payroll reports: admin only.
router.get('/salary-distribution', authenticate, requireRole('admin'), ctrl.salaryDistribution);
router.get('/salary-sheet', authenticate, requireRole('admin'), ctrl.salarySheet);

export default router;
