import express from 'express';
const router = express.Router();
import { originalCompanyOnly } from '../../middleware/tenant';
import { handleStandupWebhook, handleInternalStandup } from '../../controllers/discordWebhook.controller';

router.use(originalCompanyOnly);

router.post('/standup', handleStandupWebhook);

router.post('/standup-submit', handleInternalStandup);

export default router;
