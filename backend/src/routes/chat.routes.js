import { Router } from 'express';
import * as chatController from '../controllers/chat.controller.js';
import { protect, tenantIsolation, requirePermission } from '../middlewares/auth.middleware.js';
import chatUpload from '../middlewares/chatUpload.middleware.js';
import validate from '../middlewares/validate.middleware.js';
import * as chatValidator from '../validators/chat.validator.js';
import { RESOURCES, ACTIONS } from '../constants/index.js';

const router = Router();

router.use(protect, tenantIsolation);

router.post(
  '/sessions',
  requirePermission(RESOURCES.CHAT, ACTIONS.CREATE),
  validate(chatValidator.createSession),
  chatController.createSession
);

router.post(
  '/sessions/:sessionId/messages',
  requirePermission(RESOURCES.CHAT, ACTIONS.CREATE),
  validate(chatValidator.sendMessage),
  chatController.sendMessage
);
 
router.post(
  '/sessions/:sessionId/media',
  requirePermission(RESOURCES.CHAT, ACTIONS.CREATE),
  chatUpload.single('media'),
  chatController.sendMediaMessage
);

router.get(
  '/sessions/my',
  requirePermission(RESOURCES.CHAT, ACTIONS.READ),
  validate(chatValidator.listSessions),
  chatController.getMySessions
);

router.post(
  '/sessions/:sessionId/close',
  requirePermission(RESOURCES.CHAT, ACTIONS.CREATE),
  chatController.closeSession
);

export default router;
