// Per-user settings stored server-side. Users only ever read/write their own.
import express from 'express';
import * as ctrl from '../../controllers/userPreference.controller';
import { authenticate } from '../../middleware/auth';

const router = express.Router();

router.get('/:key', authenticate, ctrl.get);
router.put('/:key', authenticate, ctrl.set);

export default router;
