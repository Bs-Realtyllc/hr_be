import express from 'express';
import { authenticate } from '../../middleware/auth';
import * as ctrl from '../../controllers/performance360.controller';

const router = express.Router();

// Preview raw aggregated metrics without running AI
router.get('/preview', authenticate, ctrl.preview);

// Generate a new 360 review (triggers aggregation + AI — may take 15–30 s)
router.post('/generate', authenticate, ctrl.generate);

// List all reviews (admin/lead)
router.get('/', authenticate, ctrl.list);

// All reviews for a specific employee
router.get('/employee/:employeeId', authenticate, ctrl.listForEmployee);

// Single review
router.get('/:id', authenticate, ctrl.getOne);

// Save manager's edited draft (not yet finalised)
router.patch('/:id/draft', authenticate, ctrl.saveDraft);

// Lock and finalise
router.patch('/:id/finalise', authenticate, ctrl.finalise);

export default router;
