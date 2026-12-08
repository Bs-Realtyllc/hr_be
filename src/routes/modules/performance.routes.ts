import express from 'express';
const router = express.Router();
import * as ctrl from '../../controllers/performance.controller';
import { authenticate } from '../../middleware/auth';

// ── Calibration (must be before /:id routes) ──
router.get('/calibration', authenticate, ctrl.calibrationList);

// ── Cycles ────────────────────────────────────
router.get('/cycles', authenticate, ctrl.listCycles);
router.post('/cycles', authenticate, ctrl.createCycle);
router.get('/cycles/:id', authenticate, ctrl.getCycle);
router.put('/cycles/:id', authenticate, ctrl.updateCycle);

// ── Reviews ───────────────────────────────────
router.get('/trend/:employeeId', authenticate, ctrl.trend);
router.get('/', authenticate, ctrl.list);
router.post('/', authenticate, ctrl.create);
router.put('/:id/request-self-assess', authenticate, ctrl.requestSelfAssess);
router.put('/:id/self-assess', authenticate, ctrl.submitSelfAssess);
router.put('/:id/final-rating', authenticate, ctrl.updateFinalRating);
router.put('/:id/submit', authenticate, ctrl.submit);
router.put('/:id/acknowledge', authenticate, ctrl.acknowledge);
router.put('/:id', authenticate, ctrl.update);
router.delete('/:id', authenticate, ctrl.remove);

export default router;
