import express from 'express';
const router = express.Router();
import * as ctrl from '../../controllers/analytics.controller';
import { authenticate } from '../../middleware/auth';

router.get('/leave-balance', authenticate, ctrl.leaveBalance);

export default router;
