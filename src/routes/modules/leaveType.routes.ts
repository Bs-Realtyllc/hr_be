import express from 'express';
const router = express.Router();
import * as ctrl from '../../controllers/leaveType.controller';
import { authenticate, requireRole } from '../../middleware/auth';

router.get('/', authenticate, ctrl.list);
router.post('/', authenticate, requireRole('admin'), ctrl.create);
router.put('/:key', authenticate, requireRole('admin'), ctrl.update);

export default router;
