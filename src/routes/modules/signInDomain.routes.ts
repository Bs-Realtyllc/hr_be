import express from 'express';
const router = express.Router();
import * as ctrl from '../../controllers/signInDomain.controller';
import { authenticate, requireRole } from '../../middleware/auth';

// Settings → Sign-in (admin only).
router.get('/', authenticate, requireRole('admin'), ctrl.list);
router.post('/', authenticate, requireRole('admin'), ctrl.add);
router.delete('/:domain', authenticate, requireRole('admin'), ctrl.remove);

export default router;
