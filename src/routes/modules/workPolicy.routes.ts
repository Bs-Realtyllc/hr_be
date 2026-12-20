import express from 'express';
const router = express.Router();
import * as ctrl from '../../controllers/workPolicy.controller';
import { authenticate, requireRole } from '../../middleware/auth';

router.get('/', authenticate, ctrl.get);
router.put('/', authenticate, requireRole('admin'), ctrl.update);

export default router;
