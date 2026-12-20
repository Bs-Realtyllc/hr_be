import express from 'express';
const router = express.Router();
import * as ctrl from '../../controllers/leaveBalance.controller';
import { authenticate, requireRole } from '../../middleware/auth';

router.get('/adjustments', authenticate, requireRole('admin'), ctrl.listAdjustments);
router.post('/adjustments', authenticate, requireRole('admin'), ctrl.addAdjustment);
router.post('/import', authenticate, requireRole('admin'), ctrl.importBalances);

export default router;
