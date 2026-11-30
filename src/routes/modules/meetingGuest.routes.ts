import express from 'express';
import * as guestCtrl from '../../controllers/meetingGuest.controller';

const router = express.Router();

// Public endpoints — no authentication required.
// Anyone with the meeting link can fetch basic info and enter the lobby.
router.get('/:id/info', guestCtrl.publicInfo);
router.post('/:id/join', guestCtrl.guestJoin);

export default router;
