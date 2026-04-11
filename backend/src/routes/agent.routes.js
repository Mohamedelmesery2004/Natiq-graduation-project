import { Router } from 'express';
import * as agentController from '../controllers/agent.controller.js';
import { protect, tenantIsolation, allowRoles } from '../middlewares/auth.middleware.js';
import validate from '../middlewares/validate.middleware.js';
import * as agentValidator from '../validators/agent.validator.js';
import upload from '../middlewares/upload.middleware.js';
import chatUpload from '../middlewares/chatUpload.middleware.js';
import { ROLES } from '../constants/index.js';

const router = Router();

// --- Public: agent login (no auth required) ---
router.post('/auth/login', validate(agentValidator.agentLogin), agentController.login);

// --- Protected: agent only ---
router.use(protect, tenantIsolation, allowRoles(ROLES.AGENT));

// Profile
router.get('/profile', agentController.getProfile);
router.patch('/profile', upload.single('profileImage'), validate(agentValidator.updateProfile), agentController.updateProfile);

// Dashboard
router.get('/dashboard/overview', validate(agentValidator.dashboardOverview), agentController.getDashboard);

// Tickets
router.get('/tickets', validate(agentValidator.listAgentTickets), agentController.listTickets);
router.get('/tickets/:ticketId', validate(agentValidator.ticketIdParam), agentController.getTicket);
router.get('/tickets/:ticketId/messages', validate(agentValidator.ticketIdParam), agentController.getTicketMessages);
router.post('/tickets/:ticketId/claim', validate(agentValidator.ticketIdParam), agentController.claimTicket);
router.post('/tickets/:ticketId/reply', validate(agentValidator.agentReply), agentController.replyToTicket);
router.post('/tickets/:ticketId/media-reply', chatUpload.single('media'), agentController.replyMediaToTicket);
router.post('/tickets/:ticketId/resolve', validate(agentValidator.ticketIdParam), agentController.resolveTicket);
router.post('/tickets/:ticketId/close', validate(agentValidator.ticketIdParam), agentController.closeTicket);

export default router;
