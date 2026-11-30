import express from 'express';
const router = express.Router();
import * as issueCtrl from '../../controllers/issue.controller';
import { authenticate } from '../../middleware/auth';

// Deliberately separate from project.routes.ts's /:id/issues* — this is
// the one issue endpoint that isn't scoped to a single project.
router.get('/mine', authenticate, issueCtrl.mine);

export default router;
