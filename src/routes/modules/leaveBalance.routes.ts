import express from 'express';
const router = express.Router();
import * as ctrl from '../../controllers/leaveBalance.controller';
import { authenticate, requireRole } from '../../middleware/auth';

// Settings → Leave Balances (admin only).
router.get('/adjustments', authenticate, requireRole('admin'), ctrl.adjustments);
router.post('/adjustments', authenticate, requireRole('admin'), ctrl.adjust);
router.post('/import', authenticate, requireRole('admin'), ctrl.importStarting);

export default router;
