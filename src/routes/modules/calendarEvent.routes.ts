import express from 'express';
import { authenticate, requireRole } from '../../middleware/auth';
import * as ctrl from '../../controllers/calendarEvent.controller';

const router = express.Router();

router.get('/',           authenticate, ctrl.list);
router.post('/',          authenticate, requireRole('admin'), ctrl.create);
router.put('/:id',        authenticate, requireRole('admin'), ctrl.update);
router.delete('/:id',     authenticate, requireRole('admin'), ctrl.remove);
router.get('/:id/join',   authenticate, ctrl.join);

export default router;
