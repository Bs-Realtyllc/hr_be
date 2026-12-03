// "Ask for a report" on the Reports hub (admins and leads can open the hub).
import express from 'express';
import * as ctrl from '../../controllers/reportRequest.controller';
import { authenticate, requireRole } from '../../middleware/auth';

const router = express.Router();

router.get('/', authenticate, requireRole('admin', 'lead'), ctrl.list);
router.post('/', authenticate, requireRole('admin', 'lead'), ctrl.create);
router.patch('/:id', authenticate, requireRole('admin'), ctrl.updateStatus);

export default router;
