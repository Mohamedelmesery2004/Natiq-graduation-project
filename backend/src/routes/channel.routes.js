import { Router } from 'express';
import * as channelController from '../controllers/channel.controller.js';

const router = Router();

// Webhooks are NOT authenticated via JWT - they use their own verification
router.post('/telegram/webhook', channelController.telegramWebhook);
router.post('/whatsapp/mock-webhook', channelController.whatsappMockWebhook);

export default router;
