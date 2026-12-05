import express from 'express';
const router = express.Router();
import * as ctrl from '../../controllers/leavePolicy.controller';
import { authenticate, requireRole } from '../../middleware/auth';

router.get('/', authenticate, requireRole('admin'), ctrl.get);
router.put('/', authenticate, requireRole('admin'), ctrl.save);

export default router;
