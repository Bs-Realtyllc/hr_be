import express from 'express';
const router = express.Router();
import * as ctrl from '../../controllers/payroll.controller';
import { authenticate, requireRole } from '../../middleware/auth';
import * as payRun from '../../controllers/payRun.controller';

// ── Pay runs (docs/Pay_Run_Prototype_Spec_v1.0.pdf). admin = HR/Payroll Admin, lead = Finance
// Lead / executives; both manage runs. Registered before the legacy '/:id/...' routes.
const payrollManager = requireRole('admin', 'lead');
router.get('/bs-calendar', authenticate, payrollManager, payRun.listCalendar);
router.get('/runs/preview', authenticate, payrollManager, payRun.previewRun);
router.post('/runs', authenticate, payrollManager, payRun.createRun);
router.get('/runs', authenticate, payrollManager, payRun.listRuns);
router.get('/runs/:id', authenticate, payrollManager, payRun.getRun);
router.put('/runs/:id/status', authenticate, payrollManager, payRun.changeStatus);
router.get('/slips', authenticate, payRun.getSlips);
router.get('/settings', authenticate, payrollManager, payRun.getSettings);
router.put('/settings', authenticate, payrollManager, payRun.updateSettings);
router.get('/run-adjustments', authenticate, payrollManager, payRun.listAdjustments);
router.post('/run-adjustments', authenticate, payrollManager, payRun.createAdjustment);
router.delete('/run-adjustments/:id', authenticate, payrollManager, payRun.deleteAdjustment);


router.get('/', authenticate, ctrl.getPayroll);
router.get('/summary', authenticate, ctrl.getSummary);
router.get('/financial-report', authenticate, ctrl.getFinancialReport);
router.get('/adjustments', authenticate, ctrl.getAdjustments);
router.post('/year-end-bonus', authenticate, requireRole('admin'), ctrl.runYearEndBonus);
router.put('/:id/salary', authenticate, requireRole('admin'), ctrl.updateSalary);
router.put('/:id/pay-profile', authenticate, payrollManager, ctrl.updatePayProfile);
router.put('/:id/reset-password', authenticate, requireRole('admin'), ctrl.resetPassword);
router.get('/taxes', authenticate, ctrl.getTaxes);
router.put('/:id/tax-profile', authenticate, requireRole('admin'), ctrl.updateTaxProfile);

export default router;
